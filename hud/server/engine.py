"""VICE LIFE HUD state & XP calculation engine.

All metrics are derived strictly from verifiable files in my-life and personal-finance.
Every single XP point carries a source and evidence pointer so nothing is a black box.
"""
from __future__ import annotations

import json
import math
import subprocess
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .finance import load_finance_state, resolve_finance_root
from .tz import get_tz as hud_tz, now_local, today_local
from .parsers import (
    build_heatmap,
    load_config,
    load_events,
    parse_advice_ledger,
    parse_decisions,
    parse_journals,
    parse_milestones,
    parse_thoughts,
    parse_values,
    parse_work,
)

DIM_META = [
    ("physique", "PHYSIQUE", "体格精力", "睡眠、运动、喝水/起立/步数日常底盘与体态基线"),
    ("craft", "CRAFT", "专业硬实力", "论文推进、多模态/RL 科研系统、深度思考与技术沉淀"),
    ("comms", "COMMS", "表达协作", "临场结构化表达、向上成果翻译与边界前置对齐"),
    ("discipline", "DISCIPLINE", "纪律自控", "充值四道闸门、24h 冷静刹车、定投纪律与决策闭环"),
    ("bonds", "BONDS", "关系与体验", "重要关系经营、主动表达正向感受与纯体验生活"),
    ("runway", "RUNWAY", "财务护城河", "自由缓冲月数、净资产增长、资产结构与预算血条"),
]
DIM_IDS = [d[0] for d in DIM_META]

RANK_TITLES = [
    (1, "ROOKIE · 初入赛道"),
    (3, "HUSTLER · 稳步爬坡"),
    (6, "OPERATOR · 系统成型"),
    (10, "ARCHITECT · 掌控节奏"),
    (15, "VICE ICON · 自由有底气"),
    (22, "LEGEND · 长期主义大师"),
]


def level_from_xp(total_xp: int, base: int = 100, step: int = 25) -> Dict[str, Any]:
    xp = max(0, int(total_xp))
    level = 1
    rem = xp
    while True:
        need = base + step * (level - 1)
        if rem < need:
            pct = round((rem / need) * 100.0, 1) if need > 0 else 0.0
            return {
                "level": level,
                "total_xp": xp,
                "current_level_xp": rem,
                "next_level_xp": need,
                "progress_pct": pct,
            }
        rem -= need
        level += 1


def rank_title_for(level: int) -> str:
    title = RANK_TITLES[0][1]
    for min_lv, label in RANK_TITLES:
        if level >= min_lv:
            title = label
    return title


def _days_between(d_str: str, today: date) -> Optional[int]:
    try:
        return (today - date.fromisoformat(d_str[:10])).days
    except Exception:
        return None


_CONTENT_TOP_DIRS = {
    "metrics",
    "journal",
    "thoughts",
    "decisions",
    "growth",
    "values",
    "life",
    "work",
    "finance",
    "goals",
    "achievements",
    "people",
    "data",
}
_CONTENT_EXTS = {".md", ".json", ".jsonl", ".txt", ".csv"}


def round_non_neg_int(n: Any) -> int:
    v = float(n)
    if not math.isfinite(v):
        return 0
    return max(0, int(math.floor(v + 0.5)))


def _parse_iso_to_local(iso_str: Optional[str]) -> Optional[datetime]:
    if not iso_str or not isinstance(iso_str, str):
        return None
    raw = iso_str.strip()
    if not raw:
        return None
    if raw.endswith(("Z", "z")):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(raw)
    except Exception:
        return None
    tz = hud_tz()
    if dt.tzinfo is None:
        return dt.replace(tzinfo=tz)
    return dt.astimezone(tz)


def is_ts_strictly_after(a_ts: str, b_ts: str) -> bool:
    if not a_ts or not b_ts:
        return False
    a_dt = _parse_iso_to_local(a_ts)
    b_dt = _parse_iso_to_local(b_ts)
    if a_dt is not None and b_dt is not None:
        # Match JS Date.parse() whole-millisecond truncation so sub-ms microseconds never diverge
        a_ms_dt = a_dt.replace(microsecond=(a_dt.microsecond // 1000) * 1000)
        b_ms_dt = b_dt.replace(microsecond=(b_dt.microsecond // 1000) * 1000)
        return a_ms_dt > b_ms_dt
    return a_ts > b_ts


def compute_stand_total_for_day(events: List[Dict[str, Any]], day_iso: str) -> Optional[int]:
    latest_daily: Optional[Dict[str, Any]] = None
    once_list: List[Dict[str, Any]] = []
    for e in events:
        if str(e.get("date", ""))[:10] != day_iso:
            continue
        if e.get("type") in ("stand_hit", "stand_log") and e.get("value") is not None:
            latest_daily = e
        elif e.get("type") == "stand_once":
            once_list.append(e)
    if latest_daily is not None:
        total_stand = float(latest_daily["value"])
        daily_ts = str(latest_daily.get("ts") or "").strip()
        for o in once_list:
            once_ts = str(o.get("ts") or "").strip()
            if is_ts_strictly_after(once_ts, daily_ts):
                total_stand += float(o["value"]) if o.get("value") is not None else 1.0
        return round_non_neg_int(total_stand)
    if once_list:
        total_stand = sum(float(o["value"]) if o.get("value") is not None else 1.0 for o in once_list)
        return round_non_neg_int(total_stand)
    return None


def latest_stand_once_ts_for_day(events: List[Dict[str, Any]], day_iso: str) -> Optional[str]:
    latest: Optional[str] = None
    for e in events:
        if e.get("type") != "stand_once" or str(e.get("date", ""))[:10] != day_iso:
            continue
        ts = str(e.get("ts") or "").strip()
        if not ts:
            continue
        if latest is None or is_ts_strictly_after(ts, latest):
            latest = ts
    return latest


def compute_water_total_for_day(events: List[Dict[str, Any]], day_iso: str) -> Optional[int]:
    for e in reversed(events):
        if (
            e.get("type") in ("water_hit", "water_log")
            and e.get("value") is not None
            and str(e.get("date", ""))[:10] == day_iso
        ):
            return round_non_neg_int(e["value"])
    return None


def compute_tea_total_for_day(events: List[Dict[str, Any]], day_iso: str) -> Optional[int]:
    for e in reversed(events):
        if (
            e.get("type") in ("tea_hit", "tea_log")
            and e.get("value") is not None
            and str(e.get("date", ""))[:10] == day_iso
        ):
            return round_non_neg_int(e["value"])
    return None


def _format_dt_local(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    return dt.astimezone(hud_tz()).isoformat(timespec="seconds")


def _read_cloud_cache_meta(repo_dir: Path) -> Dict[str, Any]:
    meta_file = repo_dir.parent / ".meta.json"
    if not meta_file.is_file():
        return {}
    try:
        data = json.loads(meta_file.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _is_content_relpath(rel_path: str) -> bool:
    p = Path(rel_path)
    if not p.parts:
        return False
    if p.suffix.lower() not in _CONTENT_EXTS:
        return False
    if len(p.parts) == 1:
        return p.name in {"README.md", "AGENTS.md"}
    return p.parts[0] in _CONTENT_TOP_DIRS


def _repo_freshness(repo_dir: Optional[Path]) -> Tuple[Optional[datetime], Optional[str]]:
    if not repo_dir or not repo_dir.exists():
        return None, None

    tz = hud_tz()
    # Cloud mirror (e.g. /tmp/vice_hud_cache/{my-life,personal-finance}): no .git directory
    if not (repo_dir / ".git").exists():
        meta = _read_cloud_cache_meta(repo_dir)
        is_pf = repo_dir.name == "personal-finance"
        ts_key = "finance_updated_at" if is_pf else "my_life_updated_at"
        sha_key = "pf_sha" if is_pf else "ml_sha"
        sha = str(meta.get(sha_key) or "").strip()
        return _parse_iso_to_local(meta.get(ts_key)), (sha[:7] if sha else None)

    latest_dt: Optional[datetime] = None
    short_sha: Optional[str] = None
    try:
        proc = subprocess.run(
            ["git", "-C", str(repo_dir), "log", "-1", "--format=%H%x09%cI"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=2.0,
            check=False,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            parts = proc.stdout.strip().split("\t", 1)
            if parts[0]:
                short_sha = parts[0][:7]
            if len(parts) > 1 and parts[1]:
                latest_dt = _parse_iso_to_local(parts[1])
    except Exception:
        pass

    # If local repo has uncommitted edits to tracked/content text/data files, reflect newer mtime.
    # Use -c core.quotepath=false and -z so non-ASCII (e.g. Chinese) and renamed paths parse verbatim.
    try:
        st_proc = subprocess.run(
            ["git", "-C", str(repo_dir), "-c", "core.quotepath=false", "status", "--porcelain", "-z", "-uall"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=2.0,
            check=False,
        )
        if st_proc.returncode == 0 and st_proc.stdout:
            entries = st_proc.stdout.split("\0")
            i = 0
            while i < len(entries):
                entry = entries[i]
                i += 1
                if len(entry) < 4:
                    continue
                xy = entry[:2]
                rel = entry[3:]
                if "R" in xy or "C" in xy:
                    # In -z mode, renamed/copied entries emit "XY NEW_PATH\0ORIG_PATH\0"
                    i += 1
                if not _is_content_relpath(rel):
                    continue
                fp = repo_dir / rel
                if fp.is_file():
                    mtime_dt = datetime.fromtimestamp(fp.stat().st_mtime, tz=tz)
                    if latest_dt is None or mtime_dt > latest_dt:
                        latest_dt = mtime_dt
    except Exception:
        pass

    return latest_dt, short_sha


def _repo_latest_timestamp(repo_dir: Path) -> Optional[datetime]:
    return _repo_freshness(repo_dir)[0]


def _repo_short_sha(repo_dir: Optional[Path]) -> Optional[str]:
    return _repo_freshness(repo_dir)[1]


def _event_xp(ev: Dict[str, Any], xp_rules: Dict[str, Any]) -> Tuple[str, int, str]:
    ev_rules = xp_rules.get("events", {})
    etype = str(ev.get("type") or "")
    rule = ev_rules.get(etype)
    if rule:
        dim = str(ev.get("dim") or rule.get("dim") or "physique")
        if dim not in DIM_IDS:
            dim = rule.get("dim", "physique")
        return dim, int(rule.get("xp", 0)), str(rule.get("label", etype))
    # Non-XP informational events (e.g. sleep_log <7h, game_topup, overload_signal)
    dim = str(ev.get("dim") or "physique")
    if dim not in DIM_IDS:
        dim = "physique"
    return dim, 0, etype


def compute_hud_state(mylife_root: Path, today_override: Optional[date] = None) -> Dict[str, Any]:
    today = today_override or today_local()
    config = load_config(mylife_root)
    xp_rules = config.get("xp_rules", {})
    lv_base = int(xp_rules.get("level_base", 100))
    lv_step = int(xp_rules.get("level_step", 25))
    baselines = config.get("baselines", {})

    events = load_events(mylife_root)
    journals = parse_journals(mylife_root)
    decisions = parse_decisions(mylife_root, today)
    thoughts = parse_thoughts(mylife_root)
    advice_rows = parse_advice_ledger(mylife_root, today)
    milestones = parse_milestones(mylife_root)
    values_docs = parse_values(mylife_root)
    work_doc = parse_work(mylife_root)

    pf_root = resolve_finance_root(mylife_root, config)
    finance = load_finance_state(pf_root, config, events, today)

    # ------------------------------------------------------- 1. Collect transparent XP items
    # Each item: {date, title, xp, dim, source, evidence, event_type}
    xp_items: List[Dict[str, Any]] = []

    # 1a. Structured factual events from metrics/events-*.jsonl
    for ev in events:
        dim, xp, label = _event_xp(ev, xp_rules)
        if xp > 0:
            title = ev.get("note") or label
            xp_items.append(
                {
                    "id": ev.get("id", ""),
                    "date": str(ev.get("date", ""))[:10],
                    "title": title,
                    "xp": xp,
                    "dim": dim,
                    "source": ev.get("source", "event"),
                    "evidence": ev.get("evidence") or ev.get("_file", ""),
                    "event_type": ev.get("type", ""),
                }
            )

    # 1b. Historical baseline derived from my-life archives (verifiable, clickable evidence)
    for m in milestones:
        text_m = f"{m['event']} {m['meaning']}"
        if any(k in text_m for k in ("运动", "爬坡", "身体", "减重")):
            dim, xp = "physique", 40
        elif any(k in text_m for k in ("财务", "资产", "看板")):
            dim, xp = "runway", 50
        elif any(k in text_m for k in ("my-life", "记录", "反思")):
            dim, xp = "discipline", 40
        else:
            dim, xp = "craft", 40
        xp_items.append(
            {
                "id": f"archive:milestone:{m['date']}:{m['event'][:12]}",
                "date": m["date"],
                "title": f"里程碑 · {m['event']}",
                "xp": xp,
                "dim": dim,
                "source": "archive",
                "evidence": m["path"],
                "event_type": "milestone",
            }
        )

    # Journals: steady reflection credit (+5 discipline per journal day, NOT scaled by word fluff)
    for j in journals:
        xp_items.append(
            {
                "id": f"archive:journal:{j['date']}",
                "date": j["date"],
                "title": f"日记自省 · {j['title']}",
                "xp": 5,
                "dim": "discipline",
                "source": "archive",
                "evidence": j["path"],
                "event_type": "journal_reflection",
            }
        )

    # Original thoughts essays
    for t in thoughts:
        if t["is_external"]:
            continue
        slug = t["slug"]
        if "游戏充值" in slug:
            dim, xp = "discipline", 25
        elif "体力" in slug or "减重" in slug:
            dim, xp = "physique", 18
        elif "AI协作" in slug:
            dim, xp = "comms", 20
        else:
            dim, xp = "craft", 15
        xp_items.append(
            {
                "id": f"archive:thought:{slug}",
                "date": t["date"] or "2026-10-01",
                "title": f"思考沉淀 · {t['title']}",
                "xp": xp,
                "dim": dim,
                "source": "archive",
                "evidence": t["path"],
                "event_type": "thought_essay",
            }
        )

    # Decisions logged & backfilled
    for d in decisions:
        xp_items.append(
            {
                "id": f"archive:decision:{d['path']}",
                "date": d["date"],
                "title": f"结构化决策 · {d['title']}",
                "xp": 15,
                "dim": "discipline",
                "source": "archive",
                "evidence": d["path"],
                "event_type": "decision_logged",
            }
        )
        if d["backfill_state"] == "done":
            xp_items.append(
                {
                    "id": f"archive:decision_done:{d['path']}",
                    "date": d["date"],
                    "title": f"决策回填闭环 · {d['title']}",
                    "xp": 35,
                    "dim": "discipline",
                    "source": "archive",
                    "evidence": d["path"],
                    "event_type": "decision_backfill",
                }
            )

    # AI advice ledger closed items (adopted / rejected / invalidated — real feedback loop!)
    for a in advice_rows:
        if not a["is_open"]:
            xp_items.append(
                {
                    "id": f"archive:advice:{a['index']}",
                    "date": a["date"],
                    "title": f"建议台账闭环（{a['state']}）· {a['advice'][:34]}",
                    "xp": 15,
                    "dim": "discipline",
                    "source": "archive",
                    "evidence": "thoughts/AI建议台账.md",
                    "event_type": "advice_closed",
                }
            )

    # Work & Research archive (papers + internships + honors)
    for paper in work_doc.get("papers", []):
        st = paper.get("status", "")
        if any(k in st for k in ("AAAI", "CVPR", "ICML", "NeurIPS", "ACL", "ICLR", "录用", "Accepted")):
            pxp = 120
        else:
            pxp = 45
        xp_items.append(
            {
                "id": f"archive:paper:{paper['title'][:20]}",
                "date": "2026-10-26",
                "title": f"论文成果 · {paper['title']}（{st or '进行中'}）",
                "xp": pxp,
                "dim": "craft",
                "source": "archive",
                "evidence": "work/README.md",
                "event_type": "paper_archive",
            }
        )
    for intern in work_doc.get("internships", []):
        xp_items.append(
            {
                "id": f"archive:intern:{intern['org'][:16]}",
                "date": "2026-08-01",
                "title": f"实习实战 · {intern['org']}",
                "xp": 50,
                "dim": "craft",
                "source": "archive",
                "evidence": "work/README.md",
                "event_type": "internship_archive",
            }
        )
    if work_doc.get("honors"):
        xp_items.append(
            {
                "id": "archive:honors",
                "date": "2026-09-09",
                "title": f"奖学金与竞赛荣誉（{len(work_doc['honors'])} 项）",
                "xp": 40,
                "dim": "craft",
                "source": "archive",
                "evidence": "work/README.md",
                "event_type": "honors_archive",
            }
        )

    # Finance archive snapshots & runway tiers from personal-finance
    if finance["connected"]:
        for snap_date in finance["snapshot_dates"]:
            xp_items.append(
                {
                    "id": f"archive:pf_snap:{snap_date}",
                    "date": snap_date,
                    "title": f"财务快照对账 · {snap_date}",
                    "xp": 30,
                    "dim": "runway",
                    "source": "personal-finance",
                    "evidence": "finance/README.md",
                    "event_type": "finance_snapshot",
                }
            )
        runway_tiers = int(finance["runway"]["months"] // 3)
        for t_idx in range(1, min(runway_tiers, 12) + 1):
            xp_items.append(
                {
                    "id": f"archive:runway_tier:{t_idx * 3}m",
                    "date": finance["latest_date"] or today.isoformat(),
                    "title": f"自由缓冲达成 {t_idx * 3} 个月护城河",
                    "xp": 35,
                    "dim": "runway",
                    "source": "personal-finance",
                    "evidence": "finance/README.md",
                    "event_type": "runway_milestone",
                }
            )

    # ------------------------------------------------------- 2. Aggregate Six-Axis Attributes
    dim_formula_lines = {
        "physique": [
            "中等强度运动 20-44min = +15 XP，≥45min = +25 XP",
            "睡眠达标日 (≥7.0h) = +8 XP；体重/腰围测量 = +5 XP；饮食平稳 = +8 XP",
            "每日喝水 / 起立 / 步数达标 = 各 +5 XP（按日汇总更新，缺记录不扣分）",
            "主动脱离工作回血 = +15 XP（同时消除 1 颗过载警星）",
        ],
        "craft": [
            "论文阶段推进 = +40 XP，完稿提交 = +80 XP，录用 = +200 XP",
            "科研/系统突破 = +25 XP，原创思考随笔 = +15~20 XP，主线节点 = +30 XP",
            "历史底座自动计入 work/README.md 的论文、实习与荣誉档案",
        ],
        "comms": [
            "临场被追问稳住结构化表达 = +25 XP",
            "高质量向上同步 / 把技术成果翻译成指标 = +20 XP",
            "前置对齐边界、验收标准与止损点 = +25 XP",
        ],
        "discipline": [
            "24h 冷静期成功刹车 = +30 XP；月底守住游戏硬顶 = +60 XP",
            "执行美股宽基定投 = +25 XP；决策到期回填 = +35 XP；建议台账闭环 = +15 XP",
            "日记自省 = +5 XP/天（固定权重，不按字数刷分）",
        ],
        "bonds": [
            "与父母 / 伴侣 / 挚友高质量相处或主动表达正向感受 = +20 XP",
            "无产出目标纯体验 = +15 XP（同时提升自由漫游度并消星）",
            "关系雷达只做温暖提醒，不设负分惩罚",
        ],
        "runway": [
            "直连 ../personal-finance 实时按原币×fx + 前向填充口径汇总",
            "自由缓冲月数 = 防守流动资产 ÷ 月度必要支出，每跨越 3 个月 +35 XP",
            "每次完成财务对账快照 = +30 XP；实时联动 1000 元/月游戏预算血条",
        ],
    }

    attributes: List[Dict[str, Any]] = []
    total_all_xp = 0
    for dim_id, code_name, zh_name, desc in DIM_META:
        d_items = [it for it in xp_items if it["dim"] == dim_id]
        d_items.sort(key=lambda x: x["date"], reverse=True)
        d_total = sum(it["xp"] for it in d_items)
        total_all_xp += d_total
        lv = level_from_xp(d_total, lv_base, lv_step)
        recent_items = [
            it for it in d_items
            if (_days_between(it["date"], today) is not None and 0 <= (_days_between(it["date"], today) or 999) <= 30)
        ]
        recent_xp = sum(it["xp"] for it in recent_items)
        trend = "up" if recent_xp >= 30 else ("steady" if recent_xp > 0 else "idle")
        attributes.append(
            {
                "id": dim_id,
                "code": code_name,
                "zh": zh_name,
                "desc": desc,
                **lv,
                "recent_30d_xp": recent_xp,
                "recent_30d_count": len(recent_items),
                "trend": trend,
                "formula_lines": dim_formula_lines[dim_id],
                "evidence": d_items[:40],
            }
        )

    overall = level_from_xp(total_all_xp, base=350, step=75)
    overall["rank_title"] = rank_title_for(overall["level"])

    # ------------------------------------------------------- 3. Missions with live DDL countdown
    missions_out: List[Dict[str, Any]] = []
    imminent_ddls: List[Dict[str, Any]] = []
    for m in config.get("missions", []):
        steps = m.get("steps", [])
        done_cnt = sum(1 for s in steps if s.get("done"))
        pct = round((done_cnt / len(steps) * 100.0), 1) if steps else 0.0
        ddl = m.get("deadline")
        days_left = None
        if ddl:
            try:
                days_left = (date.fromisoformat(ddl) - today).days
            except ValueError:
                days_left = None
        is_completed = pct >= 100.0 or m.get("status") == "completed"
        is_urgent = (not is_completed) and days_left is not None and 0 <= days_left <= 5
        is_overdue = (not is_completed) and days_left is not None and days_left < 0
        item = {
            **m,
            "done_steps": done_cnt,
            "total_steps": len(steps),
            "progress_pct": pct,
            "days_left": days_left,
            "is_completed": is_completed,
            "is_urgent": is_urgent,
            "is_overdue": is_overdue,
        }
        missions_out.append(item)
        if (not is_completed) and days_left is not None and days_left <= 3:
            imminent_ddls.append(item)

    # ------------------------------------------------------- 4. Core HUD (Stamina, Wanted, FreeRoam)
    sleep_target = float(baselines.get("sleep_target_hours") or 7.0)
    sleep_ideal = float(baselines.get("sleep_ideal_hours") or 7.5)
    wk_target = int(baselines.get("weekly_workout_target") or 3)
    wk_min_target = float(baselines.get("weekly_workout_minutes_target") or 100.0)
    steps_target = int(baselines.get("daily_steps_target") or 9000)
    stand_target = int(baselines.get("daily_stand_hours_target") or 10)
    water_target = int(baselines.get("daily_water_target_ml") or 2500)
    tea_target = int(baselines.get("daily_tea_target") or 1)

    def _in_days(ev_d: str, window: int) -> bool:
        diff = _days_between(ev_d, today)
        return diff is not None and 0 <= diff < window

    sleep_7d = [
        float(e["value"])
        for e in events
        if e.get("type") in ("sleep_hit", "sleep_log") and e.get("value") is not None and _in_days(str(e.get("date", "")), 7)
    ]
    sleep_3d = [
        float(e["value"])
        for e in events
        if e.get("type") in ("sleep_hit", "sleep_log") and e.get("value") is not None and _in_days(str(e.get("date", "")), 3)
    ]
    workouts_7d = [
        e for e in events
        if e.get("type") in ("workout_short", "workout_long") and _in_days(str(e.get("date", "")), 7)
    ]
    workout_mins_7d = round(sum(float(e.get("value") or 30) for e in workouts_7d), 1)
    recovery_7d = [
        e for e in events
        if e.get("type") in ("rest_recovery", "diet_clean") and _in_days(str(e.get("date", "")), 7)
    ]
    overload_7d = [
        e for e in events
        if e.get("type") in ("overload_signal", "late_work") and _in_days(str(e.get("date", "")), 7)
    ]

    # Sleep score (no fake zero punishment when unlogged!)
    if sleep_7d:
        per_day_scores = []
        for h in sleep_7d:
            sc = min(100.0, (h / sleep_ideal) * 100.0)
            if h < 6.0:
                sc = max(0.0, sc - 15.0)
            per_day_scores.append(sc)
        sleep_score = round(sum(per_day_scores) / len(per_day_scores), 1)
        avg_sleep_7d: Optional[float] = round(sum(sleep_7d) / len(sleep_7d), 2)
    else:
        sleep_score = None
        avg_sleep_7d = None

    workout_score = round(
        min(100.0, max(len(workouts_7d) / max(1, wk_target), workout_mins_7d / max(1.0, wk_min_target)) * 100.0),
        1,
    )
    energy_score = max(30.0, min(100.0, 75.0 + len(recovery_7d) * 10.0 - len(overload_7d) * 15.0))

    if sleep_score is not None:
        stamina_score = round(sleep_score * 0.55 + workout_score * 0.30 + energy_score * 0.15)
        stamina_gap = None
    else:
        # Blend available signals cleanly & disclose data gap honestly
        stamina_score = round(68.0 * 0.50 + workout_score * 0.35 + energy_score * 0.15)
        stamina_gap = "近 7 天暂无睡眠数据（不按 0 分扣减；可通过快捷按钮或 vivo 截图补录）"

    # Free Roam (14 days)
    freeroam_14d = [
        e for e in events
        if e.get("type") in ("freeroam_exp", "bonds_moment", "rest_recovery") and _in_days(str(e.get("date", "")), 14)
    ]
    all_freeroam = [
        e for e in events if e.get("type") in ("freeroam_exp", "bonds_moment", "rest_recovery")
    ]
    days_since_freeroam: Optional[int] = None
    if all_freeroam:
        latest_fr = max(str(e.get("date", ""))[:10] for e in all_freeroam)
        days_since_freeroam = _days_between(latest_fr, today)

    if freeroam_14d:
        freeroam_score = min(100, 45 + len(freeroam_14d) * 25)
        freeroam_gap = None
    else:
        freeroam_score = 40
        freeroam_gap = "近 14 天尚未记录纯体验活动（有放松就随手点一次「+纯体验」）"

    # Wanted Level (0-5 stars overload alarm)
    wanted_raw = 0.0
    wanted_triggers: List[Dict[str, str]] = []
    wanted_clears: List[Dict[str, str]] = []

    if imminent_ddls:
        wanted_raw += 1.0
        names = "、".join(m["title"] for m in imminent_ddls[:2])
        wanted_triggers.append({"delta": "+1.0★", "reason": f"临近硬截止（≤3 天）：{names}"})

    if sleep_3d and (sum(sleep_3d) / len(sleep_3d)) < 6.5:
        wanted_raw += 1.2
        wanted_triggers.append({"delta": "+1.2★", "reason": f"近 3 天平均睡眠仅 {sum(sleep_3d)/len(sleep_3d):.1f}h（低于 6.5h）"})

    if overload_7d:
        add = min(2.0, len(overload_7d) * 0.8)
        wanted_raw += add
        wanted_triggers.append({"delta": f"+{add:.1f}★", "reason": f"近 7 天记录了 {len(overload_7d)} 次熬夜/过载信号"})

    # Check recent 7d journals conservatively for stress cues
    stress_journals = []
    for j in journals:
        diff = _days_between(j["date"], today)
        if diff is not None and 0 <= diff <= 14:
            if any(k in j["content"] for k in ("想离职", "完蛋", "喘粗气", "头晕", "熬夜", "焦躁")):
                stress_journals.append(j)
    if stress_journals:
        wanted_raw += 0.8
        wanted_triggers.append(
            {
                "delta": "+0.8★",
                "reason": f"近期日记存在压力信号（{stress_journals[0]['date']} · {stress_journals[0]['path']}）",
            }
        )

    if not freeroam_14d:
        wanted_raw += 0.5
        wanted_triggers.append({"delta": "+0.5★", "reason": "近 14 天未记录无产出纯体验，注意保留自留地"})

    # Clears from active recovery / pure experiences in last 5 days
    recent_clears = [
        e for e in events
        if e.get("type") in ("freeroam_exp", "rest_recovery") and _in_days(str(e.get("date", "")), 5)
    ]
    for c in recent_clears:
        wanted_raw = max(0.0, wanted_raw - 1.0)
        wanted_clears.append({"delta": "-1.0★", "reason": f"消星成功：{c.get('note') or c.get('type')}（{c.get('date')}）"})

    wanted_raw = round(max(0.0, min(5.0, wanted_raw)), 1)
    wanted_stars = int(round(wanted_raw))

    # Daily Vitality Habits (Water, Stand, Steps — daily summaries, no zero penalty when unlogged)
    today_iso = today.isoformat()

    def _daily_habit_summary(hit_type: str, log_type: str, target: int, unit: str) -> Dict[str, Any]:
        matched = [
            e for e in events
            if e.get("type") in (hit_type, log_type) and e.get("value") is not None
        ]
        today_ev = next((e for e in reversed(matched) if str(e.get("date", ""))[:10] == today_iso), None)
        recent_7d = [e for e in matched if _in_days(str(e.get("date", "")), 7)]
        hits_7d = sum(1 for e in recent_7d if round_non_neg_int(e["value"]) >= target)
        val_today = round_non_neg_int(today_ev["value"]) if today_ev is not None else None
        return {
            "value": val_today,
            "target": target,
            "unit": unit,
            "hit": val_today is not None and val_today >= target,
            "pct": round(min(100.0, (val_today / max(1, target)) * 100.0), 1) if val_today is not None else 0.0,
            "hits_7d": hits_7d,
            "logged_7d": len(recent_7d),
        }

    stand_by_day: Dict[str, int] = {}
    stand_dates = {
        str(e.get("date", ""))[:10]
        for e in events
        if e.get("type") in ("stand_hit", "stand_log", "stand_once") and str(e.get("date", ""))[:10]
    }
    for d in stand_dates:
        total_val = compute_stand_total_for_day(events, d)
        if total_val is not None:
            stand_by_day[d] = total_val

    def _stand_habit_summary() -> Dict[str, Any]:
        val_today = stand_by_day.get(today_iso)
        recent_7d_vals = [v for d, v in stand_by_day.items() if _in_days(d, 7)]
        hits_7d = sum(1 for v in recent_7d_vals if v >= stand_target)
        return {
            "value": val_today,
            "target": stand_target,
            "unit": "次",
            "hit": val_today is not None and val_today >= stand_target,
            "pct": round(min(100.0, (val_today / max(1, stand_target)) * 100.0), 1) if val_today is not None else 0.0,
            "hits_7d": hits_7d,
            "logged_7d": len(recent_7d_vals),
        }

    daily_habits = {
        "date": today_iso,
        "water": _daily_habit_summary("water_hit", "water_log", water_target, "ml"),
        "stand": _stand_habit_summary(),
        "steps": _daily_habit_summary("steps_hit", "steps_log", steps_target, "steps"),
        "tea": _daily_habit_summary("tea_hit", "tea_log", tea_target, "次"),
    }

    # Active Buffs & Debuffs
    buffs: List[Dict[str, str]] = []
    if daily_habits["water"]["hit"] and daily_habits["stand"]["hit"] and daily_habits["steps"]["hit"]:
        buffs.append({"id": "daily_vitals_sweep", "label": "今日底盘全满贯", "kind": "buff", "desc": "喝水、起立与步数今日全部达标"})
    if stamina_score >= 80 and sleep_score is not None:
        buffs.append({"id": "full_tank", "label": "满血运转", "kind": "buff", "desc": "近 7 天睡眠与体能状态在线，脑力杠杆放大中"})
    if len(workouts_7d) >= wk_target:
        buffs.append({"id": "iron_week", "label": f"本周运动达标 ×{len(workouts_7d)}", "kind": "buff", "desc": "固定日程中等强度运动已兑现"})
    if finance["connected"] and finance["runway"]["months"] >= 12:
        buffs.append({"id": "deep_runway", "label": f"缓冲 {finance['runway']['months']} 月", "kind": "buff", "desc": "防守流动性充足，拥有说不的底气"})
    if finance["game_budget"]["cooldown_count"] > 0:
        buffs.append({"id": "cold_brake", "label": f"冷静刹车 ×{finance['game_budget']['cooldown_count']}", "kind": "buff", "desc": "成功靠 24h 规则打赢冲动机制"})
    if (finance["game_budget"]["used_pct"] or 0) >= 80:
        buffs.append({"id": "game_cap_warn", "label": f"游戏预算 {finance['game_budget']['used_pct']}%", "kind": "debuff", "desc": "逼近 1000 元/月硬顶，触发第 3/4 道闸门"})
    if sleep_3d and (sum(sleep_3d) / len(sleep_3d)) < 6.5:
        buffs.append({"id": "sleep_debt", "label": "睡眠债", "kind": "debuff", "desc": "近 3 天睡眠不足，状态差先查身体别自我批判"})
    if wanted_stars >= 3:
        buffs.append({"id": "overheat", "label": "过载预警", "kind": "debuff", "desc": "警星 ≥ 3，优先安排彻底脱离工作的回血"})
    if not buffs:
        buffs.append({"id": "steady_cruise", "label": "巡航模式", "kind": "neutral", "desc": "各项状态平稳，随时可接主线或自由漫游"})

    # ------------------------------------------------------- 5. Stats Series (for STATS tab)
    daily_xp_30d = []
    for offset in range(29, -1, -1):
        d_cur = (today - timedelta(days=offset)).isoformat()
        row: Dict[str, Any] = {"date": d_cur[5:], "full_date": d_cur, "total": 0}
        for dim_id in DIM_IDS:
            row[dim_id] = 0
        for it in xp_items:
            if it["date"] == d_cur:
                row[it["dim"]] += it["xp"]
                row["total"] += it["xp"]
        daily_xp_30d.append(row)

    sleep_series = [
        {"date": str(e.get("date", ""))[:10], "hours": float(e["value"]), "target": sleep_target}
        for e in events
        if e.get("type") in ("sleep_hit", "sleep_log") and e.get("value") is not None
    ][-30:]

    workout_by_day: Dict[str, float] = {}
    for e in events:
        if e.get("type") in ("workout_short", "workout_long"):
            ds = str(e.get("date", ""))[:10]
            workout_by_day[ds] = workout_by_day.get(ds, 0.0) + float(e.get("value") or 30)
    workout_series = [
        {"date": (today - timedelta(days=off)).isoformat()[5:], "minutes": round(workout_by_day.get((today - timedelta(days=off)).isoformat(), 0.0), 1)}
        for off in range(29, -1, -1)
    ]

    weight_series = [
        {"date": str(e.get("date", ""))[:10], "kg": float(e["value"])}
        for e in events
        if e.get("type") == "body_measure" and e.get("unit") == "kg" and e.get("value") is not None
    ][-30:]

    water_series = [
        {"date": str(e.get("date", ""))[:10], "ml": round_non_neg_int(e["value"]), "target": water_target}
        for e in events
        if e.get("type") in ("water_hit", "water_log") and e.get("value") is not None
    ][-30:]

    stand_series = [
        {"date": d, "hours": stand_by_day[d], "target": stand_target}
        for d in sorted(stand_by_day.keys())[-30:]
    ]

    steps_series = [
        {"date": str(e.get("date", ""))[:10], "steps": round_non_neg_int(e["value"]), "target": steps_target}
        for e in events
        if e.get("type") in ("steps_hit", "steps_log") and e.get("value") is not None
    ][-30:]

    radar = [
        {
            "dim": a["zh"],
            "code": a["code"],
            "score": min(100, int(a["level"] * 12 + a["progress_pct"] * 0.12)),
            "level": a["level"],
        }
        for a in attributes
    ]

    heatmap = build_heatmap(journals, events, today, days=182)

    # ------------------------------------------------------- 6. Trophies / Achievements
    total_workouts = sum(1 for e in events if e.get("type") in ("workout_short", "workout_long"))
    total_sleep_hits = sum(1 for e in events if e.get("type") == "sleep_hit")
    total_daily_vital_hits = sum(1 for e in events if e.get("type") in ("water_hit", "stand_hit", "steps_hit", "tea_hit"))
    closed_advice = sum(1 for a in advice_rows if not a["is_open"])
    backfilled_decisions = sum(1 for d in decisions if d["backfill_state"] == "done")
    total_freeroam = len(all_freeroam)
    total_comms = sum(1 for e in events if e.get("dim") == "comms")

    achievements = [
        {
            "id": "ach_origin",
            "title": "ARCHITECT OF SELF",
            "zh": "人生档案启动",
            "desc": "创建 my-life 并持续写下 20 篇以上日记",
            "rarity": "RARE",
            "progress": len(journals),
            "target": 20,
            "unlocked": len(journals) >= 20,
            "unlocked_date": journals[-20]["date"] if len(journals) >= 20 else None,
        },
        {
            "id": "ach_vault",
            "title": "EYES ON THE VAULT",
            "zh": "家底首次收拢",
            "desc": "打通 personal-finance 独立财务仓并完成首次全量盘点",
            "rarity": "RARE",
            "progress": len(finance["snapshot_dates"]),
            "target": 1,
            "unlocked": finance["connected"] and len(finance["snapshot_dates"]) >= 1,
            "unlocked_date": finance["snapshot_dates"][0] if finance["snapshot_dates"] else None,
        },
        {
            "id": "ach_gates",
            "title": "FOUR GATES LOCKED",
            "zh": "四道闸门已立",
            "desc": "关闭免密支付并确立游戏充值月度硬顶规则",
            "rarity": "EPIC",
            "progress": 2,
            "target": 2,
            "unlocked": True,
            "unlocked_date": "2026-12-02",
        },
        {
            "id": "ach_paper_grinder",
            "title": "PAPER GRINDER",
            "zh": "科研多线推进",
            "desc": "在 work/README.md 沉淀 4 篇及以上核心研究工作",
            "rarity": "EPIC",
            "progress": len(work_doc.get("papers", [])),
            "target": 4,
            "unlocked": len(work_doc.get("papers", [])) >= 4,
            "unlocked_date": "2026-12-07",
        },
        {
            "id": "ach_cold_brake",
            "title": "COLD BRAKE",
            "zh": "冷静刹车大师",
            "desc": "通过 24h 冷静期成功拦截 3 次冲动消费/充值",
            "rarity": "RARE",
            "progress": finance["game_budget"]["cooldown_count"],
            "target": 3,
            "unlocked": finance["game_budget"]["cooldown_count"] >= 3,
            "unlocked_date": None,
        },
        {
            "id": "ach_iron_routine",
            "title": "IRON ROUTINE",
            "zh": "体能重启 · 10 次实战",
            "desc": "在事件流中累计记录 10 次中等强度及以上运动",
            "rarity": "RARE",
            "progress": total_workouts,
            "target": 10,
            "unlocked": total_workouts >= 10,
            "unlocked_date": None,
        },
        {
            "id": "ach_well_rested",
            "title": "FULL STAMINA",
            "zh": "睡眠护城河",
            "desc": "累计记录 7 个睡眠达标日（≥7.0h）",
            "rarity": "COMMON",
            "progress": total_sleep_hits,
            "target": 7,
            "unlocked": total_sleep_hits >= 7,
            "unlocked_date": None,
        },
        {
            "id": "ach_daily_vitals",
            "title": "HYDRATED & MOVING",
            "zh": "日常底盘达人",
            "desc": "累计达成 7 次每日喝水 / 起立 / 步数达标",
            "rarity": "COMMON",
            "progress": total_daily_vital_hits,
            "target": 7,
            "unlocked": total_daily_vital_hits >= 7,
            "unlocked_date": None,
        },
        {
            "id": "ach_smooth_talker",
            "title": "STEADY ON MIC",
            "zh": "临场不慌",
            "desc": "累计完成 5 次高质量临场汇报或向上指标翻译",
            "rarity": "RARE",
            "progress": total_comms,
            "target": 5,
            "unlocked": total_comms >= 5,
            "unlocked_date": None,
        },
        {
            "id": "ach_decision_closer",
            "title": "HEIST PAYOUT",
            "zh": "决策回填闭环",
            "desc": "完成至少 1 条决策日志的「实际结果」到期回填",
            "rarity": "EPIC",
            "progress": backfilled_decisions,
            "target": 1,
            "unlocked": backfilled_decisions >= 1,
            "unlocked_date": None,
        },
        {
            "id": "ach_advice_loop",
            "title": "SIGNAL OVER NOISE",
            "zh": "反馈闭环者",
            "desc": "在 AI 建议台账中验证并结案 10 条建议",
            "rarity": "RARE",
            "progress": closed_advice,
            "target": 10,
            "unlocked": closed_advice >= 10,
            "unlocked_date": None,
        },
        {
            "id": "ach_freeroam",
            "title": "FREE ROAM CITIZEN",
            "zh": "不出售的生命时间",
            "desc": "累计解锁 5 次不设产出目标的纯体验或关系陪伴",
            "rarity": "RARE",
            "progress": total_freeroam,
            "target": 5,
            "unlocked": total_freeroam >= 5,
            "unlocked_date": None,
        },
        {
            "id": "ach_fortress",
            "title": "12-MONTH FORTRESS",
            "zh": "一年底气护城河",
            "desc": "防守流动性达到 ≥ 12 个月必要生活支出",
            "rarity": "LEGENDARY",
            "progress": round(finance["runway"]["months"], 1),
            "target": 12,
            "unlocked": finance["connected"] and finance["runway"]["months"] >= 12.0,
            "unlocked_date": finance["latest_date"] if (finance["connected"] and finance["runway"]["months"] >= 12.0) else None,
        },
    ]

    # ------------------------------------------------------- 7. Live Feed (recent events + docs)
    live_feed: List[Dict[str, Any]] = []
    for ev in reversed(events[-25:]):
        dim, xp, label = _event_xp(ev, xp_rules)
        live_feed.append(
            {
                "id": ev.get("id", ""),
                "date": str(ev.get("date", ""))[:10],
                "ts": ev.get("ts", ""),
                "kind": "event",
                "dim": dim,
                "xp": xp,
                "title": ev.get("note") or label,
                "meta": f"{ev.get('value')}{ev.get('unit')}" if ev.get("value") is not None else "",
                "source": ev.get("source", "event"),
                "evidence": ev.get("evidence", ""),
            }
        )
    for j in journals[:8]:
        live_feed.append(
            {
                "id": f"feed:journal:{j['date']}",
                "date": j["date"],
                "ts": j["date"],
                "kind": "journal",
                "dim": "discipline",
                "xp": 5,
                "title": f"日记 · {j['title']}",
                "meta": f"{j['words']} 字",
                "source": "journal",
                "evidence": j["path"],
            }
        )
    live_feed.sort(key=lambda x: (x["date"], x["ts"]), reverse=True)

    # ------------------------------------------------------- 8. Codex catalog (lightweight index)
    codex_docs: List[Dict[str, Any]] = []
    for j in journals:
        codex_docs.append({"kind": "journal", "title": j["title"], "date": j["date"], "words": j["words"], "excerpt": j["excerpt"], "path": j["path"]})
    for t in thoughts:
        codex_docs.append({"kind": "thought", "title": t["title"], "date": t["date"], "words": t["words"], "excerpt": t["excerpt"], "path": t["path"], "is_external": t["is_external"]})
    for d in decisions:
        codex_docs.append({"kind": "decision", "title": d["title"], "date": d["date"], "words": d["words"], "excerpt": d["excerpt"], "path": d["path"], "backfill_state": d["backfill_state"], "due": d["due"]})
    for v in values_docs:
        codex_docs.append({"kind": "values", "title": v["title"], "date": "", "words": v["words"], "excerpt": v["excerpt"], "path": v["path"]})
    if work_doc.get("content"):
        codex_docs.append({"kind": "work", "title": work_doc["title"], "date": "", "words": work_doc["words"], "excerpt": f"{len(work_doc['papers'])} 篇论文 · {len(work_doc['internships'])} 段核心实习", "path": work_doc["path"]})

    total_words = sum(j["words"] for j in journals) + sum(t["words"] for t in thoughts) + sum(d["words"] for d in decisions)

    now_iso = now_local().isoformat(timespec="seconds")
    ml_dt, ml_sha = _repo_freshness(mylife_root)
    pf_dt, pf_sha = _repo_freshness(pf_root) if (pf_root and pf_root.exists()) else (None, None)
    ml_updated = _format_dt_local(ml_dt)
    pf_updated = _format_dt_local(pf_dt)
    dts = [dt for dt in (ml_dt, pf_dt) if dt is not None]
    content_updated_at = _format_dt_local(max(dts)) if dts else now_iso

    return {
        "generated_at": now_iso,
        "content_updated_at": content_updated_at,
        "freshness": {
            "content_updated_at": content_updated_at,
            "my_life_updated_at": ml_updated,
            "finance_updated_at": pf_updated,
            "my_life_sha": ml_sha,
            "finance_sha": pf_sha,
        },
        "today": today.isoformat(),
        "profile": {
            **config.get("profile", {}),
            **overall,
            "total_journals": len(journals),
            "total_thoughts": len(thoughts),
            "total_decisions": len(decisions),
            "total_milestones": len(milestones),
            "total_events": len(events),
            "total_words": total_words,
        },
        "baselines": baselines,
        "xp_rules": xp_rules,
        "repos": {
            "my_life_path": str(mylife_root),
            "personal_finance_connected": finance["connected"],
            "personal_finance_path": finance["repo_path"],
        },
        "cores": {
            "stamina": {
                "score": stamina_score,
                "sleep_score": sleep_score,
                "workout_score": workout_score,
                "energy_score": round(energy_score, 1),
                "avg_sleep_7d": avg_sleep_7d,
                "sleep_days_7d": len(sleep_7d),
                "workouts_7d": len(workouts_7d),
                "workout_mins_7d": workout_mins_7d,
                "data_gap": stamina_gap,
            },
            "wanted": {
                "stars": wanted_stars,
                "raw": wanted_raw,
                "status": "CRITICAL · 立刻回血" if wanted_stars >= 4 else ("ELEVATED · 注意消星" if wanted_stars >= 2 else ("LOW · 轻微压力" if wanted_stars == 1 else "CLEAR · 节奏从容")),
                "triggers": wanted_triggers,
                "clears": wanted_clears,
            },
            "freeroam": {
                "score": freeroam_score,
                "count_14d": len(freeroam_14d),
                "days_since_last": days_since_freeroam,
                "data_gap": freeroam_gap,
            },
            "daily_habits": daily_habits,
            "buffs": buffs,
        },
        "attributes": attributes,
        "missions": missions_out,
        "decisions": [
            {k: v for k, v in d.items() if k != "content"}
            for d in decisions
        ],
        "advice_ledger": {
            "total": len(advice_rows),
            "open_count": sum(1 for a in advice_rows if a["is_open"]),
            "overdue_count": sum(1 for a in advice_rows if a["is_overdue"]),
            "closed_count": closed_advice,
            "rows": advice_rows,
        },
        "finance": finance,
        "trophies": {
            "milestones": milestones,
            "achievements": achievements,
            "unlocked_count": sum(1 for a in achievements if a["unlocked"]),
            "total_count": len(achievements),
        },
        "stats_series": {
            "daily_xp_30d": daily_xp_30d,
            "sleep_series": sleep_series,
            "workout_series": workout_series,
            "weight_series": weight_series,
            "water_series": water_series,
            "stand_series": stand_series,
            "steps_series": steps_series,
            "radar": radar,
            "heatmap": heatmap,
        },
        "work": {k: v for k, v in work_doc.items() if k != "content"},
        "live_feed": live_feed[:30],
        "codex": codex_docs,
    }
