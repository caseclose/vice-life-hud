"""Stateless Cloud API dispatcher for VICE LIFE HUD on Vercel Python Functions.

Authenticates every request with HttpOnly signed session cookie, mirrors
your private my-life + optional personal-finance repos into /tmp via GitHub API, runs
the exact same engine/actions as local HUD, and commits mutations straight back
to private GitHub repos.
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import tempfile
import urllib.parse
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from .actions import (
    _event_file_rel,
    action_add_mission,
    action_finance_account,
    action_finance_expense,
    action_finance_investment,
    action_import_keep,
    action_import_vivo_export,
    action_patch_baselines,
    action_post_event,
    action_post_events_batch,
    action_toggle_mission_step,
    action_update_advice,
)
from .auth import (
    clear_session_cookie,
    cloud_config_status,
    is_authenticated,
    mint_session_cookie,
    verify_password,
)
from .engine import compute_hud_state
from .finance import append_account, append_expense, append_investment, resolve_finance_root
from .github_store import CACHE_ROOT, GitHubConflictError, sync_repos, update_file
from .importers import parse_vivo_export_bytes, sync_from_keep
from .parsers import append_event, load_config, safe_read_doc, save_config
from .tz import now_local, today_local

ResponseTuple = Tuple[int, Dict[str, Any], List[Tuple[str, str]]]


def _is_https(headers: Dict[str, str]) -> bool:
    proto = (headers.get("x-forwarded-proto") or "").lower()
    host = (headers.get("host") or "").lower()
    if proto:
        return proto == "https"
    return not (host.startswith("127.0.0.1") or host.startswith("localhost"))


def _client_key(headers: Dict[str, str]) -> str:
    xff = (headers.get("x-forwarded-for") or "").split(",")[0].strip()
    return xff or "default"


def _detect_level_ups(prev_state: Dict[str, Any], new_state: Dict[str, Any]) -> List[Dict[str, Any]]:
    prev_lvs = {a["id"]: a["level"] for a in prev_state.get("attributes", [])}
    ups = []
    for a in new_state.get("attributes", []):
        old_lv = prev_lvs.get(a["id"], a["level"])
        if a["level"] > old_lv:
            ups.append({"dim": a["id"], "code": a["code"], "zh": a["zh"], "level": a["level"]})
    return ups


def _record_commit(commits: List[Dict[str, Any]], res: Dict[str, Any]) -> None:
    if not res.get("skipped"):
        commits.append({
            "repo": res["repo"],
            "path": res["path"],
            "commit_sha": res["commit_sha"],
            "committed_at": res.get("committed_at", ""),
            "message": res["message"],
        })


def _seed_stage_dir(repo_kind: str, mirror_root: Path, stage_root: Path, target_rel: str) -> None:
    """Seed an isolated per-attempt staging directory with lightweight context files (read-only copy)."""
    if not mirror_root.exists():
        return
    if repo_kind == "my-life":
        m_src = mirror_root / "metrics"
        if m_src.is_dir():
            m_dst = stage_root / "metrics"
            m_dst.mkdir(parents=True, exist_ok=True)
            cfg_src = m_src / "config.json"
            if cfg_src.is_file():
                shutil.copy2(cfg_src, m_dst / "config.json")
            for p in m_src.glob("events-*.jsonl"):
                if p.is_file():
                    shutil.copy2(p, m_dst / p.name)
    elif repo_kind == "personal-finance":
        d_src = mirror_root / "data"
        if d_src.is_dir():
            d_dst = stage_root / "data"
            d_dst.mkdir(parents=True, exist_ok=True)
            for p in d_src.glob("*.csv"):
                if p.is_file():
                    shutil.copy2(p, d_dst / p.name)
    # Also ensure parent dir of target_rel exists
    (stage_root / target_rel).parent.mkdir(parents=True, exist_ok=True)


def _atomic_mirror_update(
    repo_kind: str,
    rel_path: str,
    mirror_root: Path,
    mutate_fn: Callable[[Path], bool],
    message: str,
    commits: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """Run `mutate_fn(stage_root)` in an isolated temp dir against fresh remote content inside `update_file`.

    Never mutates shared `mirror_root` before commit succeeds, eliminating concurrent shared-mirror
    races and duplicate rows across 409/422 retries.
    """
    clean_rel = rel_path.lstrip("/")

    def _updater(latest_content: str) -> Dict[str, Any]:
        with tempfile.TemporaryDirectory(prefix="vice-hud-stage-") as td:
            stage_root = Path(td)
            _seed_stage_dir(repo_kind, mirror_root, stage_root, clean_rel)
            stage_target = stage_root / clean_rel
            stage_target.parent.mkdir(parents=True, exist_ok=True)
            if latest_content:
                stage_target.write_text(latest_content, encoding="utf-8")
            elif stage_target.exists():
                stage_target.unlink()

            changed = mutate_fn(stage_root)
            if not changed:
                return {"content": latest_content, "changed": False}
            new_text = stage_target.read_text(encoding="utf-8") if stage_target.exists() else ""
            return {"content": new_text, "changed": True}

    c_res = update_file(repo_kind, clean_rel, _updater, message)
    _record_commit(commits, c_res)
    return c_res


def handle_cloud_request(
    method: str,
    path: str,
    query: Dict[str, List[str]],
    headers: Dict[str, str],
    raw_body: bytes,
) -> ResponseTuple:
    """Handle one API request. Returns (status_code, json_payload, extra_headers)."""
    norm_headers = {k.lower(): v for k, v in headers.items()}
    secure_cookie = _is_https(norm_headers)
    configured, config_err = cloud_config_status()
    authed = is_authenticated(norm_headers.get("cookie"))

    # --- Public Auth Endpoints ---
    if path == "/api/auth/session" and method == "GET":
        return 200, {
            "mode": "cloud",
            "auth_required": True,
            "authenticated": authed if configured else False,
            "configured": configured,
            "config_error": config_err if not configured else None,
        }, []

    if path == "/api/auth/logout" and method == "POST":
        return 200, {"ok": True, "authenticated": False}, [("Set-Cookie", clear_session_cookie(secure=secure_cookie))]

    if path == "/api/auth/login" and method == "POST":
        if not configured:
            return 503, {"error": config_err}, []
        try:
            body = json.loads(raw_body.decode("utf-8")) if raw_body else {}
        except Exception:
            return 400, {"error": "请求体 JSON 无效"}, []
        pwd = str(body.get("password") or "")
        remember = bool(body.get("remember", True))
        ok, err_msg = verify_password(pwd, client_key=_client_key(norm_headers))
        if not ok:
            status = 429 if err_msg and "锁定" in err_msg else 401
            return status, {"error": err_msg or "口令错误", "authenticated": False}, []
        cookie = mint_session_cookie(remember=remember, secure=secure_cookie)
        return 200, {"ok": True, "authenticated": True, "mode": "cloud"}, [("Set-Cookie", cookie)]

    # --- Fail-Closed Guard for ALL Other /api/* Endpoints ---
    if not configured:
        return 503, {"error": config_err, "configured": False}, []
    if not authed:
        return 401, {"error": "请先输入口令解锁 VICE LIFE HUD", "auth_required": True}, []

    # --- Authenticated Read Endpoints ---
    try:
        if method == "GET" and path == "/api/state":
            force = query.get("refresh", ["0"])[0] == "1"
            ml_root, _, sync_info = sync_repos(force=force)
            state = compute_hud_state(ml_root)
            state["cloud"] = sync_info
            return 200, state, []

        if method == "GET" and path == "/api/doc":
            rel = query.get("path", [""])[0]
            ml_root, _, _ = sync_repos(force=False)
            doc = safe_read_doc(ml_root, rel) if rel else None
            if doc is None:
                return 404, {"error": "文档不存在或路径受限"}, []
            return 200, doc, []

        if method == "GET" and path == "/api/git/status":
            _, _, sync_info = sync_repos(force=True)
            return 200, {
                "mode": "cloud",
                "my_life": {"available": True, "branch": sync_info["branch"], "sha": sync_info["my_life_sha"], "dirty": False, "changed_count": 0},
                "personal_finance": {"available": bool(sync_info["finance_sha"]), "branch": sync_info["branch"], "sha": sync_info["finance_sha"], "dirty": False, "changed_count": 0},
            }, []

        # --- Authenticated Mutation Endpoints (GitHub Direct Write) ---
        if method in ("POST", "PATCH"):
            try:
                body = json.loads(raw_body.decode("utf-8")) if raw_body else {}
            except Exception as e:
                return 400, {"error": f"JSON 解析失败: {e}"}, []

            # Always sync latest remote SHAs right before any mutation to prevent conflicts
            ml_root, pf_root, _ = sync_repos(force=True)
            prev_state = compute_hud_state(ml_root)
            commits: List[Dict[str, Any]] = []
            res: Dict[str, Any] = {"ok": True}
            toast: Optional[Dict[str, Any]] = None

            if method == "PATCH" and path == "/api/config/baselines":
                def _do_baselines(stage_root: Path) -> bool:
                    nonlocal res, toast
                    res, toast, changed = action_patch_baselines(stage_root, dict(body))
                    return bool(changed)

                _atomic_mirror_update("my-life", "metrics/config.json", ml_root, _do_baselines, "hud: 更新体格与财务基线配置", commits)

            elif method == "POST" and path == "/api/events":
                raw_type = str(body.get("type") or "").strip()
                if not raw_type:
                    raise ValueError("缺少事件类型 type")
                ev_date = str(body.get("date") or today_local().isoformat())[:10]
                ev_rel = _event_file_rel(ev_date)

                if raw_type == "body_measure" and body.get("value") is not None and body.get("value") != "":
                    unit = str(body.get("unit") or "kg")
                    if unit in ("kg", "cm"):
                        num_v = float(body["value"])
                        bl_msg = f"hud: 建立体重基线 {num_v:g}kg" if unit == "kg" else f"hud: 建立腰围基线 {num_v:g}cm"

                        def _do_auto_bl(stage_root: Path) -> bool:
                            cfg = load_config(stage_root)
                            bl = cfg.setdefault("baselines", {})
                            if unit == "kg" and bl.get("weight_baseline_kg") is None:
                                bl["weight_baseline_kg"] = num_v
                                save_config(stage_root, cfg)
                                return True
                            if unit == "cm" and bl.get("waist_baseline_cm") is None:
                                bl["waist_baseline_cm"] = num_v
                                save_config(stage_root, cfg)
                                return True
                            return False

                        _atomic_mirror_update("my-life", "metrics/config.json", ml_root, _do_auto_bl, bl_msg, commits)

                label_preview = str(body.get("note") or raw_type)[:40]

                def _do_post_event(stage_root: Path) -> bool:
                    nonlocal res, toast
                    res, toast, changed = action_post_event(stage_root, dict(body), auto_baseline=False)
                    return bool(changed)

                _atomic_mirror_update("my-life", ev_rel, ml_root, _do_post_event, f"hud: 记录事件 {label_preview}", commits)

            elif method == "POST" and path == "/api/events/batch":
                items = body.get("events")
                if not isinstance(items, list) or not items:
                    raise ValueError("events 必须是非空数组")
                by_file: Dict[str, List[Dict[str, Any]]] = {}
                for ev in items:
                    if not isinstance(ev, dict):
                        continue
                    d_str = str(ev.get("date") or today_local().isoformat())[:10]
                    by_file.setdefault(_event_file_rel(d_str), []).append(ev)

                total_ins, total_skip = 0, 0
                for rel_p, file_items in sorted(by_file.items()):
                    f_res: Dict[str, Any] = {}

                    def _do_batch(stage_root: Path, fi=file_items) -> bool:
                        nonlocal f_res
                        f_res, _, ch = action_post_events_batch(stage_root, {"events": [dict(x) for x in fi]})
                        return bool(ch)

                    _atomic_mirror_update("my-life", rel_p, ml_root, _do_batch, f"hud: 批量导入 {len(file_items)} 条行为事件", commits)
                    total_ins += int(f_res.get("inserted", 0))
                    total_skip += int(f_res.get("skipped", 0))

                res = {"ok": True, "inserted": total_ins, "skipped": total_skip}
                toast = {
                    "kind": "xp" if total_ins > 0 else "info",
                    "headline": f"批量导入完成 · 新增 {total_ins} 条",
                    "detail": f"幂等跳过重复 {total_skip} 条",
                }

            elif method == "POST" and path == "/api/missions/toggle":
                mid = str(body.get("mission_id") or "")
                sid = str(body.get("step_id") or "")
                today_str = today_local().isoformat()
                toggle_ctx: Dict[str, Any] = {}

                def _do_toggle_cfg(stage_root: Path) -> bool:
                    cfg = load_config(stage_root)
                    target_m = next((m for m in cfg.get("missions", []) if m.get("id") == mid), None)
                    if not target_m:
                        raise ValueError(f"找不到任务 {mid}")
                    target_s = next((s for s in target_m.get("steps", []) if s.get("id") == sid), None)
                    if not target_s:
                        raise ValueError(f"找不到任务节点 {sid}")
                    new_done = not bool(target_s.get("done"))
                    target_s["done"] = new_done
                    if new_done:
                        target_s["done_date"] = today_str
                    else:
                        target_s.pop("done_date", None)
                    save_config(stage_root, cfg)
                    toggle_ctx.update({
                        "done": new_done,
                        "step_title": target_s["title"],
                        "mission_title": target_m["title"],
                        "dim": target_m.get("dim", "craft"),
                        "all_done": all(s.get("done") for s in target_m.get("steps", [])),
                    })
                    return True

                _atomic_mirror_update("my-life", "metrics/config.json", ml_root, _do_toggle_cfg, f"hud: 更新任务节点 {mid}/{sid}", commits)
                if toggle_ctx.get("done"):
                    ev_rel = _event_file_rel(today_str)

                    def _do_mission_ev(stage_root: Path) -> bool:
                        _, inserted = append_event(
                            stage_root,
                            {
                                "id": f"mission:{mid}:{sid}",
                                "date": today_str,
                                "dim": toggle_ctx["dim"],
                                "type": "mission_step",
                                "note": f"完成节点：{toggle_ctx['step_title']}（{toggle_ctx['mission_title']}）",
                                "source": "hud_mission",
                                "evidence": "metrics/config.json",
                            },
                        )
                        return inserted

                    _atomic_mirror_update("my-life", ev_rel, ml_root, _do_mission_ev, f"hud: 任务节点事件 {toggle_ctx['step_title'][:36]}", commits)
                    all_done = bool(toggle_ctx.get("all_done"))
                    toast = {
                        "kind": "mission" if all_done else "xp",
                        "headline": "MISSION PASSED!" if all_done else f"{toggle_ctx['dim'].upper()} ▲ +30 XP",
                        "detail": toggle_ctx["mission_title"] if all_done else toggle_ctx["step_title"],
                        "xp": 30,
                    }
                res = {"ok": True, "done": bool(toggle_ctx.get("done"))}

            elif method == "POST" and path == "/api/missions":
                title = str(body.get("title") or "").strip()
                if not title:
                    raise ValueError("任务标题不能为空")

                def _do_add_mission(stage_root: Path) -> bool:
                    nonlocal res, toast
                    res, toast, changed = action_add_mission(stage_root, dict(body))
                    return bool(changed)

                _atomic_mirror_update("my-life", "metrics/config.json", ml_root, _do_add_mission, f"hud: 新增任务 {title[:40]}", commits)

            elif method == "POST" and path == "/api/advice/update":
                idx = int(body.get("index"))
                new_state_str = str(body.get("state") or "").strip()

                def _do_advice(stage_root: Path) -> bool:
                    nonlocal res, toast
                    res, toast, changed = action_update_advice(stage_root, dict(body))
                    return bool(changed)

                _atomic_mirror_update("my-life", "thoughts/AI建议台账.md", ml_root, _do_advice, f"hud: 更新 AI 建议台账 #{idx} -> {new_state_str}", commits)

            elif method == "POST" and path == "/api/finance/account":
                if pf_root is None:
                    raise ValueError("未找到 personal-finance 仓库数据")
                d_str = str(body.get("date") or today_local().isoformat())[:10]

                def _do_acc(stage_root: Path) -> bool:
                    nonlocal res, toast
                    r = append_account(stage_root, dict(body))
                    res = {"ok": True, **r}
                    toast = {
                        "kind": "xp" if r["inserted"] else "info",
                        "headline": "FINANCE · 账户快照已写入" if r["inserted"] else "FINANCE · 重复记录已跳过",
                        "detail": f"{body.get('institution', '')} {body.get('account_name', '')}",
                    }
                    return bool(r["inserted"])

                _atomic_mirror_update(
                    "personal-finance",
                    "data/accounts.csv",
                    pf_root,
                    _do_acc,
                    f"data(hud): 录入 {d_str} {body.get('institution', '')} {body.get('account_name', '')}",
                    commits,
                )

            elif method == "POST" and path == "/api/finance/investment":
                if pf_root is None:
                    raise ValueError("未找到 personal-finance 仓库数据")
                d_str = str(body.get("date") or today_local().isoformat())[:10]
                inv_inserted = False

                def _do_inv(stage_root: Path) -> bool:
                    nonlocal res, toast, inv_inserted
                    r = append_investment(stage_root, dict(body))
                    inv_inserted = bool(r["inserted"])
                    res = {"ok": True, **r}
                    toast = {
                        "kind": "xp" if inv_inserted else "info",
                        "headline": "FINANCE · 持仓已写入双仓同步" if inv_inserted else "FINANCE · 重复持仓已跳过",
                        "detail": f"{body.get('institution', '')} {body.get('name', '')}",
                    }
                    return inv_inserted

                _atomic_mirror_update(
                    "personal-finance",
                    "data/investments.csv",
                    pf_root,
                    _do_inv,
                    f"data(hud): 录入 {d_str} 持仓 {body.get('name', '')}",
                    commits,
                )
                if inv_inserted and body.get("is_dca"):
                    ev_rel = _event_file_rel(d_str)

                    def _do_dca_ev(stage_root: Path) -> bool:
                        _, ok = append_event(
                            stage_root,
                            {
                                "date": d_str,
                                "dim": "discipline",
                                "type": "finance_dca",
                                "note": f"按纪律定投 · {body.get('name', '')}",
                                "source": "hud_finance",
                                "evidence": "finance/README.md",
                            },
                        )
                        return ok

                    _atomic_mirror_update("my-life", ev_rel, ml_root, _do_dca_ev, f"hud: 记录定投纪律 {body.get('name', '')}", commits)

            elif method == "POST" and path == "/api/finance/expense":
                now = now_local()
                ref_id = str(body.get("ref_id") or f"exp:{now.date().isoformat()}:{now.strftime('%H%M%S')}")
                body["ref_id"] = ref_id
                d_str = str(body.get("date") or now.date().isoformat())[:10]
                pf_res: Optional[Dict[str, Any]] = None

                if pf_root is not None:
                    def _do_exp(stage_root: Path) -> bool:
                        nonlocal pf_res
                        pf_res = append_expense(stage_root, dict(body))
                        return bool(pf_res.get("inserted"))

                    _atomic_mirror_update(
                        "personal-finance",
                        "data/expenses.csv",
                        pf_root,
                        _do_exp,
                        f"data(hud): 录入支出 {d_str} {body.get('category', '')} {body.get('item', '')}",
                        commits,
                    )

                cat = str(body.get("category") or "游戏充值")
                if "游戏" in cat:
                    amt_cny = pf_res["amount_cny"] if pf_res else float(body.get("amount") or 0)
                    ev_rel = _event_file_rel(d_str)

                    def _do_game_ev(stage_root: Path) -> bool:
                        _, ok = append_event(
                            stage_root,
                            {
                                "id": f"game_topup:{ref_id}",
                                "date": d_str,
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
                        return ok

                    _atomic_mirror_update("my-life", ev_rel, ml_root, _do_game_ev, f"hud: 同步游戏预算消耗 {body.get('item', '')}", commits)

                toast = {
                    "kind": "warn" if "游戏" in cat else "info",
                    "headline": f"游戏预算已扣减 · {body.get('item', '')}" if "游戏" in cat else "支出已记录",
                    "detail": "已同步写入 personal-finance 与看板血条",
                }
                res = {"ok": True, "pf_result": pf_res}

            elif method == "POST" and path == "/api/import/vivo-export":
                filename = str(body.get("filename") or "vivo_export.zip")
                b64 = str(body.get("content_base64") or "")
                password = body.get("password") or None
                dry_run = bool(body.get("dry_run", True))
                if not b64:
                    raise ValueError("缺少文件内容 content_base64")
                raw = base64.b64decode(b64)
                cfg = load_config(ml_root)
                parsed = parse_vivo_export_bytes(filename, raw, password=password, baselines=cfg.get("baselines"))
                if dry_run:
                    return 200, {"ok": True, "dry_run": True, **parsed}, []

                by_file_v: Dict[str, List[Dict[str, Any]]] = {}
                for ev in parsed["events"]:
                    d_str = str(ev.get("date") or today_local().isoformat())[:10]
                    by_file_v.setdefault(_event_file_rel(d_str), []).append(ev)

                total_ins, total_skip = 0, 0
                for rel_p, file_evs in sorted(by_file_v.items()):
                    f_counts = {"ins": 0, "skip": 0}

                    def _do_vivo(stage_root: Path, fe=file_evs, fc=f_counts) -> bool:
                        fc["ins"], fc["skip"] = 0, 0
                        for ev in fe:
                            is_daily = str(ev.get("type") or "") in ("steps_hit", "steps_log", "stand_hit", "stand_log", "water_hit", "water_log", "tea_hit", "tea_log")
                            _, ok = append_event(stage_root, dict(ev), allow_update=is_daily)
                            if ok:
                                fc["ins"] += 1
                            else:
                                fc["skip"] += 1
                        return fc["ins"] > 0

                    _atomic_mirror_update("my-life", rel_p, ml_root, _do_vivo, f"hud: 导入 vivo 健康数据 {len(file_evs)} 条", commits)
                    total_ins += f_counts["ins"]
                    total_skip += f_counts["skip"]

                toast = {
                    "kind": "xp" if total_ins > 0 else "info",
                    "headline": f"VIVO 健康导入 · 新增 {total_ins} 条",
                    "detail": f"来自 {filename}（跳过重复 {total_skip} 条）",
                }
                res = {"ok": True, "dry_run": False, "inserted": total_ins, "skipped": total_skip}

            elif method == "POST" and path == "/api/import/keep-sync":
                account = str(body.get("account") or "").strip()
                password = str(body.get("password") or "").strip()
                dry_run = bool(body.get("dry_run", False))
                keep_res = sync_from_keep(account, password, CACHE_ROOT / "keep_session.json")
                if dry_run:
                    return 200, {"ok": True, "dry_run": True, **keep_res}, []

                by_file_k: Dict[str, List[Dict[str, Any]]] = {}
                for ev in keep_res["events"]:
                    d_str = str(ev.get("date") or today_local().isoformat())[:10]
                    by_file_k.setdefault(_event_file_rel(d_str), []).append(ev)

                total_ins, total_skip = 0, 0
                for rel_p, file_evs in sorted(by_file_k.items()):
                    f_counts = {"ins": 0, "skip": 0}

                    def _do_keep(stage_root: Path, fe=file_evs, fc=f_counts) -> bool:
                        fc["ins"], fc["skip"] = 0, 0
                        for ev in fe:
                            _, ok = append_event(stage_root, dict(ev))
                            if ok:
                                fc["ins"] += 1
                            else:
                                fc["skip"] += 1
                        return fc["ins"] > 0

                    _atomic_mirror_update("my-life", rel_p, ml_root, _do_keep, f"hud: Keep 桥接同步 {len(file_evs)} 条运动", commits)
                    total_ins += f_counts["ins"]
                    total_skip += f_counts["skip"]

                toast = {
                    "kind": "xp" if total_ins > 0 else "info",
                    "headline": f"KEEP 同步完成 · 新增 {total_ins} 条运动",
                    "detail": f"vivo 健康 → Keep 桥接（跳过重复 {total_skip} 条）",
                }
                res = {"ok": True, "inserted": total_ins, "skipped": total_skip}

            else:
                return 404, {"error": f"未知接口: {path}"}, []

            new_state = compute_hud_state(ml_root)
            level_ups = _detect_level_ups(prev_state, new_state)
            payload: Dict[str, Any] = {
                **res,
                "toast": toast,
                "level_ups": level_ups,
                "cloud_commits": commits,
                "state": new_state,
            }
            return 200, payload, []

        return 404, {"error": f"未知接口: {method} {path}"}, []
    except GitHubConflictError as ce:
        return 409, {"error": str(ce)}, []
    except ValueError as ve:
        return 400, {"error": str(ve)}, []
    except Exception as exc:
        return 500, {"error": str(exc)}, []
