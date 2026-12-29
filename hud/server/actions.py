"""Shared mutation actions used by BOTH local HTTP server and Cloud Vercel Functions.

Every action mutates files under mylife_root (and sibling personal-finance when applicable)
and returns (result_dict, toast_dict, changed_files), where changed_files is a list of
(repo_kind, rel_path, commit_message) tuples ready for GitHub API commits in cloud mode.
"""
from __future__ import annotations

import base64
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .engine import (
    compute_stand_total_for_day,
    compute_tea_total_for_day,
    compute_water_total_for_day,
    is_ts_strictly_after,
    latest_stand_once_ts_for_day,
    round_non_neg_int,
)
from .finance import (
    append_account,
    append_expense,
    append_investment,
    resolve_finance_root,
)
from .importers import parse_vivo_export_bytes, sync_from_keep
from .parsers import (
    append_event,
    load_config,
    load_events,
    save_config,
    update_advice_row,
)
from .tz import now_local, today_local

ChangedFile = Tuple[str, str, str]  # (repo_kind, rel_path, commit_message)


def _event_file_rel(ev_date: str) -> str:
    yr = ev_date[:4] if len(ev_date) >= 4 and ev_date[:4].isdigit() else str(today_local().year)
    return f"metrics/events-{yr}.jsonl"


def prepare_event_for_append(
    mylife_root: Path,
    raw_body: Dict[str, Any],
    cfg: Dict[str, Any],
) -> Tuple[Dict[str, Any], str, bool, Optional[Dict[str, Any]], str]:
    body = dict(raw_body)
    rules = cfg.get("xp_rules", {}).get("events", {})
    etype = str(body.get("type") or "").strip()
    if not etype:
        raise ValueError("缺少事件类型 type")

    bl_cfg = cfg.get("baselines", {})
    ev_date = str(body.get("date") or today_local().isoformat())[:10]
    body["date"] = ev_date
    rel_path = _event_file_rel(ev_date)

    raw_delta = body.get("delta")
    delta_num: Optional[float] = None
    if raw_delta is not None and raw_delta != "":
        try:
            delta_num = float(raw_delta)
        except (TypeError, ValueError):
            raise ValueError("delta 必须是大于 0 的数字")
        if not math.isfinite(delta_num) or delta_num <= 0:
            raise ValueError("delta 必须是大于 0 的数字")

    val = body.get("value")
    allow_update = False

    if etype == "workout" and val is not None and val != "":
        etype = "workout_long" if float(val) >= 45 else "workout_short"
        body["type"] = etype
        body.setdefault("unit", "min")
    elif etype == "sleep" and val is not None and val != "":
        target = float(bl_cfg.get("sleep_target_hours") or 7.0)
        etype = "sleep_hit" if float(val) >= target else "sleep_log"
        body["type"] = etype
        body.setdefault("unit", "h")
    elif etype in ("steps", "steps_hit", "steps_log") and val is not None and val != "":
        target = int(bl_cfg.get("daily_steps_target") or 9000)
        v_int = round_non_neg_int(val)
        etype = "steps_hit" if v_int >= target else "steps_log"
        body["type"] = etype
        body["dim"] = "physique"
        body["value"] = v_int
        body["unit"] = "steps"
        body.setdefault("id", f"{ev_date}:steps_daily")
        if not str(body.get("note") or "").strip():
            body["note"] = f"今日步数 {v_int:,} 步" + ("（达标）" if v_int >= target else "")
        allow_update = True
    elif etype in ("stand", "stand_hit", "stand_log"):
        if delta_num is not None or (val is not None and val != ""):
            target = int(bl_cfg.get("daily_stand_hours_target") or 10)
            if delta_num is not None:
                events = load_events(mylife_root)
                cur_total = compute_stand_total_for_day(events, ev_date) or 0
                v_int = round_non_neg_int(cur_total + delta_num)
                if not body.get("ts"):
                    latest_once_ts = latest_stand_once_ts_for_day(events, ev_date)
                    now_iso = now_local().isoformat(timespec="seconds")
                    if latest_once_ts and is_ts_strictly_after(latest_once_ts, now_iso):
                        body["ts"] = latest_once_ts
            else:
                v_int = round_non_neg_int(val)
            etype = "stand_hit" if v_int >= target else "stand_log"
            body["type"] = etype
            body["dim"] = "physique"
            body["value"] = v_int
            body["unit"] = "次"
            body.setdefault("id", f"{ev_date}:stand_daily")
            if not str(body.get("note") or "").strip():
                body["note"] = f"今日起立 {v_int} 次" + ("（达标）" if v_int >= target else "")
            allow_update = True
    elif etype in ("water", "water_hit", "water_log"):
        if delta_num is not None or (val is not None and val != ""):
            target = int(bl_cfg.get("daily_water_target_ml") or 2500)
            if delta_num is not None:
                events = load_events(mylife_root)
                cur_total = compute_water_total_for_day(events, ev_date) or 0
                v_int = round_non_neg_int(cur_total + delta_num)
            else:
                v_int = round_non_neg_int(val)
            etype = "water_hit" if v_int >= target else "water_log"
            body["type"] = etype
            body["dim"] = "physique"
            body["value"] = v_int
            body["unit"] = "ml"
            body.setdefault("id", f"{ev_date}:water_daily")
            if not str(body.get("note") or "").strip():
                body["note"] = f"今日喝水 {v_int} ml" + ("（达标）" if v_int >= target else "")
            allow_update = True
    elif etype in ("tea", "tea_hit", "tea_log"):
        if delta_num is not None or (val is not None and val != ""):
            target = int(bl_cfg.get("daily_tea_target") or 1)
            if delta_num is not None:
                events = load_events(mylife_root)
                cur_total = compute_tea_total_for_day(events, ev_date) or 0
                v_int = round_non_neg_int(cur_total + delta_num)
            else:
                v_int = round_non_neg_int(val)
            etype = "tea_hit" if v_int >= target else "tea_log"
            body["type"] = etype
            body["dim"] = "physique"
            body["value"] = v_int
            body["unit"] = "次"
            body.setdefault("id", f"{ev_date}:tea_daily")
            if not str(body.get("note") or "").strip():
                body["note"] = f"今日下午茶 {v_int} 次" + ("（达标）" if v_int >= target else "")
            allow_update = True

    body.pop("delta", None)
    rule = rules.get(etype)
    if rule and not body.get("dim"):
        body["dim"] = rule["dim"]

    return body, etype, allow_update, rule, rel_path


def action_post_event(
    mylife_root: Path,
    body: Dict[str, Any],
    *,
    auto_baseline: bool = True,
) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    cfg = load_config(mylife_root)
    prepared, etype, allow_update, rule, ev_rel = prepare_event_for_append(mylife_root, body, cfg)
    val = prepared.get("value")

    changed: List[ChangedFile] = []

    if auto_baseline and etype == "body_measure" and val is not None and val != "":
        unit = str(prepared.get("unit") or "kg")
        bl = cfg.setdefault("baselines", {})
        if unit == "kg" and bl.get("weight_baseline_kg") is None:
            bl["weight_baseline_kg"] = float(val)
            save_config(mylife_root, cfg)
            changed.append(("my-life", "metrics/config.json", f"hud: 建立体重基线 {float(val):g}kg"))
        elif unit == "cm" and bl.get("waist_baseline_cm") is None:
            bl["waist_baseline_cm"] = float(val)
            save_config(mylife_root, cfg)
            changed.append(("my-life", "metrics/config.json", f"hud: 建立腰围基线 {float(val):g}cm"))

    record, inserted = append_event(mylife_root, prepared, allow_update=allow_update)
    if inserted:
        label = record.get("note") or (rule.get("label") if rule else etype)
        changed.append(("my-life", ev_rel, f"hud: 记录事件 {label[:40]}"))

    xp_gain = (int(rule.get("xp", 0)) if rule else 0) if inserted else 0
    dim_code = str(record.get("dim", "physique")).upper()
    if inserted:
        toast = {
            "kind": "xp" if xp_gain > 0 else ("clear" if etype in ("freeroam_exp", "rest_recovery") else "info"),
            "headline": f"{dim_code} ▲ +{xp_gain} XP" if xp_gain > 0 else f"{dim_code} · 已记录",
            "detail": record.get("note") or (rule.get("label") if rule else etype),
            "dim": record.get("dim"),
            "xp": xp_gain,
        }
        res_payload: Dict[str, Any] = {"ok": True, "inserted": True, "event": record, "xp": xp_gain}
    else:
        toast = {
            "kind": "info",
            "headline": f"{dim_code} · 该记录已存在",
            "detail": "该记录已存在，未重复写入",
            "dim": record.get("dim"),
            "xp": 0,
        }
        res_payload = {
            "ok": True,
            "inserted": False,
            "event": record,
            "xp": 0,
            "message": "该记录已存在，未重复写入",
        }
    return res_payload, toast, changed


def action_post_events_batch(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    items = body.get("events")
    if not isinstance(items, list) or not items:
        raise ValueError("events 必须是非空数组")
    cfg = load_config(mylife_root)
    inserted_cnt = 0
    skipped_cnt = 0
    touched_rel = set()
    for ev in items:
        if not isinstance(ev, dict):
            continue
        prepared, _, allow_upd, _, ev_rel = prepare_event_for_append(mylife_root, ev, cfg)
        _, ok = append_event(mylife_root, prepared, allow_update=allow_upd)
        if ok:
            inserted_cnt += 1
            touched_rel.add(ev_rel)
        else:
            skipped_cnt += 1

    changed: List[ChangedFile] = [
        ("my-life", rel, f"hud: 批量导入 {inserted_cnt} 条行为事件")
        for rel in sorted(touched_rel)
    ]
    toast = {
        "kind": "xp" if inserted_cnt > 0 else "info",
        "headline": f"批量导入完成 · 新增 {inserted_cnt} 条",
        "detail": f"幂等跳过重复 {skipped_cnt} 条",
    }
    return {"ok": True, "inserted": inserted_cnt, "skipped": skipped_cnt}, toast, changed


def action_toggle_mission_step(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]], List[ChangedFile]]:
    mid = str(body.get("mission_id") or "")
    sid = str(body.get("step_id") or "")
    cfg = load_config(mylife_root)
    target_m = next((m for m in cfg.get("missions", []) if m.get("id") == mid), None)
    if not target_m:
        raise ValueError(f"找不到任务 {mid}")
    target_s = next((s for s in target_m.get("steps", []) if s.get("id") == sid), None)
    if not target_s:
        raise ValueError(f"找不到任务节点 {sid}")

    new_done = not bool(target_s.get("done"))
    target_s["done"] = new_done
    today_str = today_local().isoformat()
    if new_done:
        target_s["done_date"] = today_str
    else:
        target_s.pop("done_date", None)

    save_config(mylife_root, cfg)
    changed: List[ChangedFile] = [
        ("my-life", "metrics/config.json", f"hud: {'完成' if new_done else '取消'}任务节点 {target_s['title'][:36]}")
    ]

    toast = None
    if new_done:
        rec, inserted = append_event(
            mylife_root,
            {
                "id": f"mission:{mid}:{sid}",
                "date": today_str,
                "dim": target_m.get("dim", "craft"),
                "type": "mission_step",
                "note": f"完成节点：{target_s['title']}（{target_m['title']}）",
                "source": "hud_mission",
                "evidence": "metrics/config.json",
            },
        )
        if inserted:
            changed.append(("my-life", _event_file_rel(today_str), f"hud: 任务节点事件 {target_s['title'][:36]}"))
        all_done = all(s.get("done") for s in target_m.get("steps", []))
        toast = {
            "kind": "mission" if all_done else "xp",
            "headline": "MISSION PASSED!" if all_done else f"{target_m.get('dim', 'craft').upper()} ▲ +30 XP",
            "detail": target_m["title"] if all_done else target_s["title"],
            "xp": 30,
        }
    return {"ok": True, "done": new_done}, toast, changed


def action_add_mission(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    title = str(body.get("title") or "").strip()
    if not title:
        raise ValueError("任务标题不能为空")
    steps_raw = body.get("steps") or []
    if isinstance(steps_raw, str):
        steps_raw = [ln.strip() for ln in steps_raw.splitlines() if ln.strip()]
    steps = [
        {"id": f"s{i + 1}", "title": str(st), "done": False}
        for i, st in enumerate(steps_raw)
        if str(st).strip()
    ]
    if not steps:
        steps = [{"id": "s1", "title": title, "done": False}]

    cfg = load_config(mylife_root)
    new_m = {
        "id": f"m-{now_local().strftime('%Y%m%d%H%M%S')}",
        "title": title,
        "kind": str(body.get("kind") or "side"),
        "dim": str(body.get("dim") or "craft"),
        "deadline": body.get("deadline") or None,
        "status": "active",
        "notes": str(body.get("notes") or "").strip(),
        "steps": steps,
    }
    cfg.setdefault("missions", []).insert(0, new_m)
    save_config(mylife_root, cfg)
    changed: List[ChangedFile] = [("my-life", "metrics/config.json", f"hud: 新增任务 {title[:40]}")]
    toast = {"kind": "mission", "headline": "NEW MISSION ACCEPTED", "detail": title}
    return {"ok": True, "mission": new_m}, toast, changed


def action_update_advice(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    idx = int(body.get("index"))
    new_state = str(body.get("state") or "").strip()
    feedback = str(body.get("feedback") or "").strip()
    updated = update_advice_row(mylife_root, idx, new_state, feedback, today_local())
    if updated is None:
        raise ValueError(f"找不到台账条目 #{idx}")
    changed: List[ChangedFile] = [
        ("my-life", "thoughts/AI建议台账.md", f"hud: 更新 AI 建议台账 #{idx} -> {new_state}")
    ]
    toast = {
        "kind": "xp" if new_state != "待定" else "info",
        "headline": f"台账更新 · {new_state}",
        "detail": updated["advice"][:48],
    }
    return {"ok": True, "updated": updated}, toast, changed


def action_patch_baselines(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    cfg = load_config(mylife_root)
    bl = cfg.setdefault("baselines", {})
    allowed_keys = {
        "sleep_target_hours", "sleep_ideal_hours",
        "weekly_workout_target", "weekly_workout_minutes_target",
        "daily_steps_target", "daily_stand_hours_target", "daily_water_target_ml",
        "game_monthly_cap_cny", "monthly_essential_expense_cny",
        "monthly_essential_expense_calibrated",
        "weight_baseline_kg", "weight_target_kg", "waist_baseline_cm",
    }
    for k, v in body.items():
        if k in allowed_keys:
            bl[k] = v
    save_config(mylife_root, cfg)
    changed: List[ChangedFile] = [("my-life", "metrics/config.json", "hud: 更新体格与财务基线配置")]
    toast = {"kind": "info", "headline": "基线配置已更新", "detail": "角色目标与计算口径已实时生效"}
    return {"ok": True, "baselines": bl}, toast, changed


def action_finance_account(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    cfg = load_config(mylife_root)
    pf_root = resolve_finance_root(mylife_root, cfg)
    if pf_root is None:
        raise ValueError("未找到 personal-finance 仓库数据")
    res = append_account(pf_root, body)
    changed: List[ChangedFile] = []
    if res["inserted"]:
        d = res["row"]["date"]
        changed.append(("personal-finance", "data/accounts.csv", f"data(hud): 录入 {d} {body.get('institution', '')} {body.get('account_name', '')}"))
    toast = {
        "kind": "xp" if res["inserted"] else "info",
        "headline": "FINANCE · 账户快照已写入" if res["inserted"] else "FINANCE · 重复记录已跳过",
        "detail": f"{body.get('institution', '')} {body.get('account_name', '')}",
    }
    return {"ok": True, **res}, toast, changed


def action_finance_investment(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    cfg = load_config(mylife_root)
    pf_root = resolve_finance_root(mylife_root, cfg)
    if pf_root is None:
        raise ValueError("未找到 personal-finance 仓库数据")
    res = append_investment(pf_root, body)
    changed: List[ChangedFile] = []
    if res["inserted"]:
        d = res["row"]["date"]
        changed.append(("personal-finance", "data/investments.csv", f"data(hud): 录入 {d} 持仓 {body.get('name', '')}"))
        if body.get("is_dca"):
            rec, ok = append_event(
                mylife_root,
                {
                    "date": str(body.get("date") or today_local().isoformat())[:10],
                    "dim": "discipline",
                    "type": "finance_dca",
                    "note": f"按纪律定投 · {body.get('name', '')}",
                    "source": "hud_finance",
                    "evidence": "finance/README.md",
                },
            )
            if ok:
                changed.append(("my-life", _event_file_rel(rec["date"]), f"hud: 记录定投纪律 {body.get('name', '')}"))
    toast = {
        "kind": "xp" if res["inserted"] else "info",
        "headline": "FINANCE · 持仓已写入双仓同步" if res["inserted"] else "FINANCE · 重复持仓已跳过",
        "detail": f"{body.get('institution', '')} {body.get('name', '')}",
    }
    return {"ok": True, **res}, toast, changed


def action_finance_expense(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Dict[str, Any], List[ChangedFile]]:
    cfg = load_config(mylife_root)
    pf_root = resolve_finance_root(mylife_root, cfg)
    now = now_local()
    ref_id = str(body.get("ref_id") or f"exp:{now.date().isoformat()}:{now.strftime('%H%M%S')}")
    body["ref_id"] = ref_id
    changed: List[ChangedFile] = []

    pf_res = None
    if pf_root is not None:
        pf_res = append_expense(pf_root, body)
        if pf_res.get("inserted"):
            d = pf_res["row"]["date"]
            changed.append((
                "personal-finance",
                "data/expenses.csv",
                f"data(hud): 录入支出 {d} {body.get('category', '')} {body.get('item', '')}",
            ))

    cat = str(body.get("category") or "游戏充值")
    if "游戏" in cat:
        amt_cny = pf_res["amount_cny"] if pf_res else float(body.get("amount") or 0)
        rec, ok = append_event(
            mylife_root,
            {
                "id": f"game_topup:{ref_id}",
                "date": str(body.get("date") or now.date().isoformat())[:10],
                "dim": "discipline",
                "type": "game_topup",
                "value": amt_cny,
                "unit": "cny",
                "note": f"{body.get('item') or '游戏充值'}（¥{amt_cny:.0f}）",
                "source": "hud_finance",
                "evidence": "thoughts/游戏充值的四道闸门.md",
                "meta": {"ref_id": ref_id},
            },
        )
        if ok:
            changed.append(("my-life", _event_file_rel(rec["date"]), f"hud: 同步游戏预算消耗 {body.get('item', '')}"))

    toast = {
        "kind": "warn" if "游戏" in cat else "info",
        "headline": f"游戏预算已扣减 · {body.get('item', '')}" if "游戏" in cat else "支出已记录",
        "detail": "已同步写入 personal-finance 与看板血条",
    }
    return {"ok": True, "pf_result": pf_res}, toast, changed


def action_import_vivo_export(mylife_root: Path, body: Dict[str, Any]) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]], List[ChangedFile]]:
    filename = str(body.get("filename") or "vivo_export.zip")
    b64 = str(body.get("content_base64") or "")
    password = body.get("password") or None
    dry_run = bool(body.get("dry_run", True))
    if not b64:
        raise ValueError("缺少文件内容 content_base64")
    raw = base64.b64decode(b64)
    cfg = load_config(mylife_root)
    parsed = parse_vivo_export_bytes(filename, raw, password=password, baselines=cfg.get("baselines"))
    if dry_run:
        return {"ok": True, "dry_run": True, **parsed}, None, []

    inserted_cnt, skipped_cnt = 0, 0
    touched_rel = set()
    for ev in parsed["events"]:
        is_daily = str(ev.get("type") or "") in ("steps_hit", "steps_log", "stand_hit", "stand_log", "water_hit", "water_log", "tea_hit", "tea_log")
        rec, ok = append_event(mylife_root, ev, allow_update=is_daily)
        if ok:
            inserted_cnt += 1
            touched_rel.add(_event_file_rel(str(rec.get("date") or today_local().isoformat())))
        else:
            skipped_cnt += 1

    changed: List[ChangedFile] = [
        ("my-life", rel, f"hud: 导入 vivo 健康数据 {inserted_cnt} 条")
        for rel in sorted(touched_rel)
    ]
    toast = {
        "kind": "xp" if inserted_cnt > 0 else "info",
        "headline": f"VIVO 健康导入 · 新增 {inserted_cnt} 条",
        "detail": f"来自 {filename}（跳过重复 {skipped_cnt} 条）",
    }
    return {"ok": True, "dry_run": False, "inserted": inserted_cnt, "skipped": skipped_cnt}, toast, changed


def action_import_keep(mylife_root: Path, body: Dict[str, Any], cache_path: Path) -> Tuple[Dict[str, Any], Optional[Dict[str, Any]], List[ChangedFile]]:
    account = str(body.get("account") or "").strip()
    password = str(body.get("password") or "").strip()
    dry_run = bool(body.get("dry_run", False))
    res = sync_from_keep(account, password, cache_path)
    if dry_run:
        return {"ok": True, "dry_run": True, **res}, None, []

    inserted_cnt, skipped_cnt = 0, 0
    touched_rel = set()
    for ev in res["events"]:
        rec, ok = append_event(mylife_root, ev)
        if ok:
            inserted_cnt += 1
            touched_rel.add(_event_file_rel(str(rec.get("date") or today_local().isoformat())))
        else:
            skipped_cnt += 1

    changed: List[ChangedFile] = [
        ("my-life", rel, f"hud: Keep 桥接同步 {inserted_cnt} 条运动")
        for rel in sorted(touched_rel)
    ]
    toast = {
        "kind": "xp" if inserted_cnt > 0 else "info",
        "headline": f"KEEP 同步完成 · 新增 {inserted_cnt} 条运动",
        "detail": f"vivo 健康 → Keep 桥接（跳过重复 {skipped_cnt} 条）",
    }
    return {"ok": True, "inserted": inserted_cnt, "skipped": skipped_cnt}, toast, changed
