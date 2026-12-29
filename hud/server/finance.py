"""Dual-repo finance reader & append-only writer for personal-finance.

Matches personal-finance/scripts/build_readme.py calculation rules verbatim:
- 8 canonical categories
- forward-fill per account key across snapshot dates
- original currency + per-row fx conversion to CNY
- cost_total takes priority over units * cost_price
- strictly append-only CSV writes with idempotent duplicate checks
"""
from __future__ import annotations

import csv
import math
import os
import re
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .tz import now_local, today_local

CATS = [
    ("银行存款", "#3B5BDB"),
    ("支付宝", "#15AABF"),
    ("微信", "#2F9E44"),
    ("现金", "#868E96"),
    ("理财", "#F59F00"),
    ("基金", "#E8590C"),
    ("股票", "#AE3EC9"),
    ("其他", "#ADB5BD"),
]
COLOR = dict(CATS)
CAT_ORDER = [c for c, _ in CATS]
STRICT_CASH_CATS = {"银行存款", "支付宝", "微信", "现金"}
DEFENSIVE_CATS = {"银行存款", "支付宝", "微信", "现金", "理财"}

RATES = {"CNY": 1.0, "USD": 6.72, "HKD": 0.86}
SYMBOL = {"CNY": "¥", "USD": "$", "HKD": "HK$"}

ACCOUNTS_HEADER = ["date", "category", "institution", "account_name", "balance", "currency", "fx", "note"]
INVESTMENTS_HEADER = [
    "date", "category", "institution", "name", "code",
    "units", "cost_price", "cost_total", "price", "market_value",
    "currency", "fx", "note",
]
EXPENSES_HEADER = ["date", "category", "item", "amount", "currency", "fx", "note", "ref_id"]

US_BROAD_INDEX_RE = re.compile(
    r"(纳指|纳斯达克|标普|SP500|S&P|QQQ|QQQM|SPY|VOO|IVV|513100|513500|159941|159655|040046|050025|270042|016532)",
    re.I,
)


def _num(v: Any, default: float = 0.0) -> float:
    try:
        return float(str(v).replace(",", "").replace("¥", "").strip())
    except (TypeError, ValueError):
        return default


def _norm_cat(c: str) -> str:
    c = (c or "").strip()
    return c if c in COLOR else "其他"


def _fx_of(row: Dict[str, Any]) -> Tuple[str, float]:
    cur = (str(row.get("currency") or "CNY")).strip().upper() or "CNY"
    try:
        fx = float(row.get("fx") or 0)
    except (TypeError, ValueError):
        fx = 0.0
    return cur, (fx if fx > 0 else RATES.get(cur, 1.0))


def _read_csv(path: Path) -> List[Dict[str, str]]:
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8-sig") as f:
        return [
            {k.strip(): (v or "").strip() for k, v in row.items() if k}
            for row in csv.DictReader(f)
            if any((v or "").strip() for v in row.values())
        ]


def resolve_finance_root(mylife_root: Path, config: Dict[str, Any]) -> Optional[Path]:
    env_dir = (os.environ.get("HUD_FINANCE_DIR") or "").strip()
    if env_dir:
        candidate = Path(env_dir).expanduser().resolve()
        if candidate.exists() and (candidate / "data").exists():
            return candidate
    rel = config.get("repos", {}).get("personal_finance_path", "../personal-finance")
    candidate = (mylife_root / rel).resolve()
    if candidate.exists() and (candidate / "data").exists():
        return candidate
    return None


def _cashflow(rows: List[Dict[str, str]], today: str) -> Dict[str, Any]:
    """Non-posting observations and reminders. Last row per ref_id wins."""
    latest = {}
    for row in rows:
        ref = row.get("ref_id")
        if ref and row.get("date") and row["date"] <= today:
            latest[ref] = row
    estimate = None
    pending = None
    reminders = []
    for row in latest.values():
        if row.get("status") != "open":
            continue
        kind, day = row.get("kind"), row["date"]
        if kind == "game_pending":
            if not pending or day >= pending["date"]:
                pending = {"date": day, "label": row.get("label", "")}
            continue
        amount, fx = _num(row.get("amount"), -1), _num(row.get("fx"))
        value = round(amount * fx, 2) if row.get("currency") and amount >= 0 and fx > 0 and math.isfinite(amount * fx) else None
        if kind == "cash_estimate" and value is not None and (not estimate or day >= estimate["date"]):
            estimate = {"date": day, "amount_cny": value}
        elif kind in ("payday", "bill") and row.get("due_date"):
            due = row["due_date"]
            if kind == "payday" and due < today:
                continue
            reminders.append({"kind": kind, "date": due, "label": row.get("label", ""), "amount_cny": value})
    return {"estimate": estimate, "game_pending": pending, "reminders": sorted(reminders, key=lambda x: x["date"])}


def load_finance_state(
    pf_root: Optional[Path],
    config: Dict[str, Any],
    mylife_events: List[Dict[str, Any]],
    today: date,
) -> Dict[str, Any]:
    baselines = config.get("baselines", {})
    monthly_expense = float(baselines.get("monthly_essential_expense_cny") or 5000.0)
    monthly_expense_calibrated = bool(baselines.get("monthly_essential_expense_calibrated", False))
    game_cap = float(baselines.get("game_monthly_cap_cny") or 1000.0)
    cur_month = today.strftime("%Y-%m")

    # Collect game topups from BOTH personal-finance/data/expenses.csv and my-life events (deduped)
    game_entries: List[Dict[str, Any]] = []
    seen_refs = set()

    if pf_root is not None:
        for r in _read_csv(pf_root / "data" / "expenses.csv"):
            d = r.get("date", "")
            cat = r.get("category", "")
            cur, fx = _fx_of(r)
            amt_cny = _num(r.get("amount")) * fx
            ref_id = r.get("ref_id") or f"pf:{d}:{cat}:{r.get('item','')}:{amt_cny:.2f}"
            if "游戏" in cat:
                seen_refs.add(ref_id)
                game_entries.append(
                    {
                        "id": ref_id,
                        "date": d,
                        "item": r.get("item") or "游戏充值",
                        "amount_cny": round(amt_cny, 2),
                        "note": r.get("note", ""),
                        "source": "personal-finance",
                    }
                )

    cooldown_saved_month = 0.0
    cooldown_saved_total = 0.0
    cooldown_count = 0
    dca_events: List[Dict[str, Any]] = []

    for ev in mylife_events:
        etype = ev.get("type", "")
        d = str(ev.get("date", ""))[:10]
        if etype == "game_topup":
            ref_id = str(ev.get("meta", {}).get("ref_id") or ev.get("id") or "")
            if ref_id and ref_id in seen_refs:
                continue
            amt = _num(ev.get("value"))
            if ref_id:
                seen_refs.add(ref_id)
            game_entries.append(
                {
                    "id": ref_id or f"ml:{d}:{amt}",
                    "date": d,
                    "item": ev.get("note") or "游戏充值",
                    "amount_cny": round(amt, 2),
                    "note": ev.get("note", ""),
                    "source": "my-life",
                }
            )
        elif etype == "cooldown_saved":
            amt = _num(ev.get("value"))
            cooldown_count += 1
            cooldown_saved_total += amt
            if d.startswith(cur_month):
                cooldown_saved_month += amt
        elif etype == "finance_dca":
            dca_events.append(ev)

    game_entries.sort(key=lambda x: x["date"], reverse=True)
    game_spent_month = round(sum(x["amount_cny"] for x in game_entries if x["date"].startswith(cur_month)), 2)
    game_remaining = round(max(0.0, game_cap - game_spent_month), 2)
    game_used_pct = round((game_spent_month / game_cap * 100.0) if game_cap > 0 else 0.0, 1)

    flow = _cashflow(_read_csv(pf_root / "data" / "cashflow.csv") if pf_root else [], today.isoformat())
    # A cap is not evidence of a zero spend. Keep the known subtotal separately.
    known = any(x["date"].startswith(cur_month) for x in game_entries)
    pending = flow["game_pending"]
    complete = known and not (pending and pending["date"].startswith(cur_month))
    budget_status = ("danger" if game_used_pct >= 90 else "warn" if game_used_pct >= 70 else "safe") if complete else "unknown"

    if pf_root is None:
        return {
            "connected": False,
            "repo_path": None,
            "latest_date": None,
            "snapshot_dates": [],
            "total_assets": 0.0,
            "total_cash": 0.0,
            "strict_cash": 0.0,
            "defensive_liquid": 0.0,
            "total_invest": 0.0,
            "total_cost": 0.0,
            "total_pnl": 0.0,
            "total_pnl_pct": 0.0,
            "delta_cny": 0.0,
            "delta_pct": 0.0,
            "allocation": [],
            "trend": [],
            "top_holdings": [],
            "accounts": [],
            "runway": {
                "months": 0.0,
                "strict_months": 0.0,
                "monthly_essential_expense_cny": monthly_expense,
                "calibrated": monthly_expense_calibrated,
            },
            "discipline": {
                "us_index_cny": 0.0,
                "us_index_pct_of_invest": 0.0,
                "non_index_count": 0,
                "non_index_items": [],
                "dca_count": len(dca_events),
                "dca_months": sorted({str(e.get("date", ""))[:7] for e in dca_events if e.get("date")}),
            },
            "cashflow": flow,
            "game_budget": {
                "recorded_cny": game_spent_month,
                "month": cur_month,
                "cap_cny": game_cap,
                "spent_cny": game_spent_month if complete else None,
                "remaining_cny": game_remaining if complete else None,
                "used_pct": game_used_pct if complete else None,
                "status": budget_status,
                "entries": game_entries[:20],
                "cooldown_count": cooldown_count,
                "cooldown_saved_month_cny": round(cooldown_saved_month, 2),
                "cooldown_saved_total_cny": round(cooldown_saved_total, 2),
            },
        }

    rows: List[Dict[str, Any]] = []
    for r in _read_csv(pf_root / "data" / "accounts.csv"):
        d = r.get("date", "")
        if not d:
            continue
        category = _norm_cat(r.get("category", ""))
        cur, fx = _fx_of(r)
        native = _num(r.get("balance"))
        rows.append(
            {
                "date": d,
                "kind": "cash",
                "category": category,
                "institution": r.get("institution", "") or category,
                "name": r.get("account_name", "") or "—",
                "code": "",
                "native": native,
                "currency": cur,
                "fx": fx,
                "value": native * fx,
                "cost": None,
                "key": ("cash", category, r.get("institution", ""), r.get("account_name", "")),
                "note": r.get("note", ""),
            }
        )

    for r in _read_csv(pf_root / "data" / "investments.csv"):
        d = r.get("date", "")
        if not d:
            continue
        category = _norm_cat(r.get("category", ""))
        cur, fx = _fx_of(r)
        units = _num(r.get("units"))
        cost_price = _num(r.get("cost_price"))
        cost_total = _num(r.get("cost_total"))
        native = _num(r.get("market_value"))
        if native == 0 and units and _num(r.get("price")):
            native = units * _num(r.get("price"))
        cost_native = cost_total or (units * cost_price if cost_price else 0.0)
        rows.append(
            {
                "date": d,
                "kind": "invest",
                "category": category,
                "institution": r.get("institution", "") or "",
                "name": r.get("name", "") or "—",
                "code": r.get("code", ""),
                "native": native,
                "currency": cur,
                "fx": fx,
                "value": native * fx,
                "units": units,
                "cost": cost_native * fx if cost_native > 0 else None,
                "cost_native": cost_native,
                "key": ("invest", category, r.get("institution", ""), r.get("code", "") or r.get("name", "")),
                "note": r.get("note", ""),
            }
        )

    rows.sort(key=lambda x: x["date"])
    latest: Dict[Any, Dict[str, Any]] = {}
    for r in rows:
        latest[r["key"]] = r

    dates = sorted({r["date"] for r in rows})
    per_date = []
    for d in dates:
        seen = {}
        for r in rows:
            if r["date"] <= d:
                seen[r["key"]] = r
        per_date.append(
            {
                "date": d,
                "total": round(sum(x["value"] for x in seen.values()), 2),
                "invest": round(sum(x["value"] for x in seen.values() if x["kind"] == "invest"), 2),
                "cash": round(sum(x["value"] for x in seen.values() if x["kind"] == "cash"), 2),
            }
        )

    positions = list(latest.values())
    total_assets = round(sum(p["value"] for p in positions), 2)
    total_cash = round(sum(p["value"] for p in positions if p["kind"] == "cash"), 2)
    total_invest = round(sum(p["value"] for p in positions if p["kind"] == "invest"), 2)
    strict_cash = round(sum(p["value"] for p in positions if p["category"] in STRICT_CASH_CATS), 2)
    defensive_liquid = round(sum(p["value"] for p in positions if p["category"] in DEFENSIVE_CATS), 2)

    costed = [p for p in positions if p["cost"] is not None]
    total_cost = round(sum(p["cost"] for p in costed), 2)
    costed_val = round(sum(p["value"] for p in costed), 2)
    total_pnl = round(costed_val - total_cost, 2)
    total_pnl_pct = round((total_pnl / total_cost * 100.0) if total_cost > 0 else 0.0, 2)

    if len(per_date) >= 2:
        prev_total = per_date[-2]["total"]
        delta_cny = round(total_assets - prev_total, 2)
        delta_pct = round((delta_cny / prev_total * 100.0) if prev_total > 0 else 0.0, 2)
    else:
        delta_cny = 0.0
        delta_pct = 0.0

    cat_sums: Dict[str, float] = {}
    for p in positions:
        cat_sums[p["category"]] = cat_sums.get(p["category"], 0.0) + p["value"]
    allocation = []
    for cat in CAT_ORDER:
        val = round(cat_sums.get(cat, 0.0), 2)
        if abs(val) > 0.01:
            allocation.append(
                {
                    "category": cat,
                    "color": COLOR[cat],
                    "value": val,
                    "pct": round((val / total_assets * 100.0) if total_assets > 0 else 0.0, 1),
                }
            )

    invest_positions = [p for p in positions if p["kind"] == "invest"]
    invest_positions.sort(key=lambda x: x["value"], reverse=True)
    top_holdings = []
    us_index_cny = 0.0
    non_index_items = []
    for p in invest_positions:
        pnl = round(p["value"] - p["cost"], 2) if p["cost"] is not None else None
        pnl_pct = round((pnl / p["cost"] * 100.0), 2) if (pnl is not None and p["cost"]) else None
        label_str = f"{p['name']} {p['code']} {p['note']}"
        is_us_index = bool(US_BROAD_INDEX_RE.search(label_str))
        if is_us_index:
            us_index_cny += p["value"]
        elif p["category"] in ("基金", "股票") and p["value"] > 0:
            non_index_items.append(
                {
                    "name": p["name"],
                    "code": p["code"],
                    "category": p["category"],
                    "institution": p["institution"],
                    "value": round(p["value"], 2),
                }
            )
        top_holdings.append(
            {
                "date": p["date"],
                "category": p["category"],
                "institution": p["institution"],
                "name": p["name"],
                "code": p["code"],
                "currency": p["currency"],
                "native": round(p["native"], 2),
                "fx": p["fx"],
                "value": round(p["value"], 2),
                "cost": round(p["cost"], 2) if p["cost"] is not None else None,
                "pnl": pnl,
                "pnl_pct": pnl_pct,
                "is_us_index": is_us_index,
                "note": p["note"],
            }
        )

    cash_accounts = [
        {
            "date": p["date"],
            "category": p["category"],
            "institution": p["institution"],
            "name": p["name"],
            "currency": p["currency"],
            "native": round(p["native"], 2),
            "fx": p["fx"],
            "value": round(p["value"], 2),
            "note": p["note"],
        }
        for p in sorted([x for x in positions if x["kind"] == "cash"], key=lambda x: x["value"], reverse=True)
    ]

    # Keep snapshot totals and allocations intact. Never add an aggregate to old balances.
    latest_cash = max((p["date"] for p in positions if p["category"] in STRICT_CASH_CATS), default="")
    if flow["estimate"] and latest_cash >= flow["estimate"]["date"]:
        flow["estimate"] = None
    estimate = flow["estimate"]
    available = estimate["amount_cny"] if estimate else defensive_liquid
    runway_months = round(available / monthly_expense, 2 if estimate else 1) if monthly_expense > 0 else 0.0
    strict_runway_months = round((available if estimate else strict_cash) / monthly_expense, 2 if estimate else 1) if monthly_expense > 0 else 0.0

    # Tier badge for boss/privacy mode (never exposes exact CNY)
    if total_assets >= 1_000_000:
        tier = "TIER V · MILLION+"
    elif total_assets >= 500_000:
        tier = "TIER IV · HALF-M"
    elif total_assets >= 200_000:
        tier = "TIER III · FORTRESS"
    elif total_assets >= 100_000:
        tier = "TIER II · BASELINE"
    elif total_assets > 0:
        tier = "TIER I · STARTER"
    else:
        tier = "TIER 0"

    return {
        "connected": True,
        "repo_path": str(pf_root),
        "latest_date": dates[-1] if dates else None,
        "snapshot_dates": dates,
        "tier": tier,
        "total_assets": total_assets,
        "total_cash": total_cash,
        "strict_cash": strict_cash,
        "defensive_liquid": defensive_liquid,
        "total_invest": total_invest,
        "total_cost": total_cost,
        "total_pnl": total_pnl,
        "total_pnl_pct": total_pnl_pct,
        "delta_cny": delta_cny,
        "delta_pct": delta_pct,
        "allocation": allocation,
        "trend": per_date,
        "top_holdings": top_holdings[:15],
        "accounts": cash_accounts,
        "runway": {
            "months": runway_months,
            "strict_months": strict_runway_months,
            "monthly_essential_expense_cny": monthly_expense,
            "calibrated": monthly_expense_calibrated,
        },
        "discipline": {
            "us_index_cny": round(us_index_cny, 2),
            "us_index_pct_of_invest": round((us_index_cny / total_invest * 100.0) if total_invest > 0 else 0.0, 1),
            "non_index_count": len(non_index_items),
            "non_index_items": non_index_items[:10],
            "dca_count": len(dca_events),
            "dca_months": sorted({str(e.get("date", ""))[:7] for e in dca_events if e.get("date")}),
        },
        "cashflow": flow,
        "game_budget": {
            "recorded_cny": game_spent_month,
            "month": cur_month,
            "cap_cny": game_cap,
            "spent_cny": game_spent_month if complete else None,
            "remaining_cny": game_remaining if complete else None,
            "used_pct": game_used_pct if complete else None,
            "status": budget_status,
            "entries": game_entries[:25],
            "cooldown_count": cooldown_count,
            "cooldown_saved_month_cny": round(cooldown_saved_month, 2),
            "cooldown_saved_total_cny": round(cooldown_saved_total, 2),
        },
    }


def _rebuild_personal_finance_readme(pf_root: Path) -> Tuple[bool, str]:
    script = pf_root / "scripts" / "build_readme.py"
    if not script.exists():
        return False, "scripts/build_readme.py 不存在"
    proc = subprocess.run(
        [sys.executable, str(script)],
        cwd=str(pf_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if proc.returncode == 0:
        return True, (proc.stdout or "OK").strip()
    return False, (proc.stderr or proc.stdout or "build_readme 失败").strip()


def append_account(pf_root: Path, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Append a row to personal-finance/data/accounts.csv following AGENTS.md rules."""
    csv_path = pf_root / "data" / "accounts.csv"
    d = str(payload.get("date") or today_local().isoformat())[:10]
    category = str(payload.get("category") or "").strip()
    if category not in COLOR:
        raise ValueError(f"非法类别 '{category}'，必须是 {CAT_ORDER} 之一")
    institution = str(payload.get("institution") or "").strip()
    account_name = str(payload.get("account_name") or "").strip()
    if not institution or not account_name:
        raise ValueError("institution 与 account_name 不能为空")
    balance = _num(payload.get("balance"), None)  # type: ignore[arg-type]
    if balance is None:
        raise ValueError("balance 必须是有效数字")
    cur, fx = _fx_of(payload)
    note = str(payload.get("note") or "").strip()

    existing = _read_csv(csv_path)
    force_amend = bool(payload.get("allow_amend", False))
    key = (d, category, institution, account_name)
    if not force_amend and any(
        (r.get("date"), r.get("category"), r.get("institution"), r.get("account_name")) == key
        for r in existing
    ):
        return {"inserted": False, "duplicate": True, "message": "同日同账户记录已存在（幂等跳过）；若需修正请勾选追加修正行"}

    write_header = not csv_path.exists() or csv_path.stat().st_size == 0
    with csv_path.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if write_header:
            w.writerow(ACCOUNTS_HEADER)
        w.writerow([d, category, institution, account_name, f"{balance:.2f}", cur, f"{fx:g}", note])

    ok, msg = _rebuild_personal_finance_readme(pf_root)
    return {
        "inserted": True,
        "duplicate": False,
        "rebuilt": ok,
        "rebuild_msg": msg,
        "row": {
            "date": d, "category": category, "institution": institution,
            "account_name": account_name, "balance": balance, "currency": cur, "fx": fx, "note": note,
        },
    }


def append_investment(pf_root: Path, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Append a row to personal-finance/data/investments.csv following AGENTS.md rules."""
    csv_path = pf_root / "data" / "investments.csv"
    d = str(payload.get("date") or today_local().isoformat())[:10]
    category = str(payload.get("category") or "基金").strip()
    if category not in COLOR:
        raise ValueError(f"非法类别 '{category}'，必须是 {CAT_ORDER} 之一")
    institution = str(payload.get("institution") or "").strip()
    name = str(payload.get("name") or "").strip()
    code = str(payload.get("code") or "").strip()
    if not institution or not name:
        raise ValueError("institution 与 name 不能为空")
    market_value = _num(payload.get("market_value"), None)  # type: ignore[arg-type]
    if market_value is None:
        raise ValueError("market_value 必须是有效数字")
    units = str(payload.get("units") or "").strip()
    cost_price = str(payload.get("cost_price") or "").strip()
    cost_total = str(payload.get("cost_total") or "").strip()
    price = str(payload.get("price") or "").strip()
    cur, fx = _fx_of(payload)
    note = str(payload.get("note") or "").strip()

    existing = _read_csv(csv_path)
    force_amend = bool(payload.get("allow_amend", False))
    ident = code or name
    key = (d, category, institution, ident)
    if not force_amend and any(
        (r.get("date"), r.get("category"), r.get("institution"), r.get("code") or r.get("name")) == key
        for r in existing
    ):
        return {"inserted": False, "duplicate": True, "message": "同日同标的持仓已存在（幂等跳过）"}

    write_header = not csv_path.exists() or csv_path.stat().st_size == 0
    with csv_path.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if write_header:
            w.writerow(INVESTMENTS_HEADER)
        w.writerow([
            d, category, institution, name, code,
            units, cost_price, cost_total, price, f"{market_value:.2f}",
            cur, f"{fx:g}", note,
        ])

    ok, msg = _rebuild_personal_finance_readme(pf_root)
    return {
        "inserted": True,
        "duplicate": False,
        "rebuilt": ok,
        "rebuild_msg": msg,
        "row": {
            "date": d, "category": category, "institution": institution,
            "name": name, "code": code, "market_value": market_value, "currency": cur, "fx": fx, "note": note,
        },
    }


def append_expense(pf_root: Path, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Append an expense (e.g. 游戏充值) to personal-finance/data/expenses.csv."""
    csv_path = pf_root / "data" / "expenses.csv"
    d = str(payload.get("date") or today_local().isoformat())[:10]
    category = str(payload.get("category") or "游戏充值").strip()
    item = str(payload.get("item") or "游戏充值").strip()
    amount = _num(payload.get("amount"), None)  # type: ignore[arg-type]
    if amount is None or amount <= 0:
        raise ValueError("amount 必须是大于 0 的有效数字")
    cur, fx = _fx_of(payload)
    note = str(payload.get("note") or "").strip()
    now_tag = now_local().strftime("%H%M%S")
    ref_id = str(payload.get("ref_id") or f"exp:{d}:{category}:{now_tag}")

    existing = _read_csv(csv_path)
    if any(r.get("ref_id") == ref_id for r in existing):
        return {"inserted": False, "duplicate": True, "ref_id": ref_id, "amount_cny": round(amount * fx, 2)}

    write_header = not csv_path.exists() or csv_path.stat().st_size == 0
    with csv_path.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if write_header:
            w.writerow(EXPENSES_HEADER)
        w.writerow([d, category, item, f"{amount:.2f}", cur, f"{fx:g}", note, ref_id])

    return {
        "inserted": True,
        "duplicate": False,
        "ref_id": ref_id,
        "amount_cny": round(amount * fx, 2),
        "row": {
            "date": d, "category": category, "item": item,
            "amount": amount, "currency": cur, "fx": fx, "note": note, "ref_id": ref_id,
        },
    }
