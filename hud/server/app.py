"""Zero-dependency local HTTP + SSE real-time server for VICE LIFE HUD.

Binds strictly to 127.0.0.1. Watches both my-life and ../personal-finance for live changes.
"""
from __future__ import annotations

import base64
import json
import mimetypes
import os
import queue
import subprocess
import threading
import time
import urllib.parse
from datetime import date, datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

from .actions import action_post_event, action_post_events_batch
from .engine import compute_hud_state, level_from_xp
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
    safe_read_doc,
    save_config,
    update_advice_row,
)

IGNORE_DIRS = {".git", "node_modules", "dist", "dashboard", ".runtime", "__pycache__", ".claude", ".workbuddy"}

MIME_OVERRIDES = {
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".webmanifest": "application/manifest+json",
    ".wasm": "application/wasm",
}


class EventBus:
    """Thread-safe SSE pub/sub bus."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subs: Set[queue.Queue] = set()

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=64)
        with self._lock:
            self._subs.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            self._subs.discard(q)

    def publish(self, event_name: str, payload: Dict[str, Any]) -> None:
        msg = f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n".encode("utf-8")
        with self._lock:
            dead = []
            for q in self._subs:
                try:
                    q.put_nowait(msg)
                except queue.Full:
                    dead.append(q)
            for q in dead:
                self._subs.discard(q)


def _scan_dir_mtimes(root: Path) -> Dict[str, float]:
    snap: Dict[str, float] = {}
    if not root.exists():
        return snap
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in IGNORE_DIRS and not d.startswith(".git")]
        for fn in filenames:
            if fn.endswith((".pyc", ".swp", ".tmp")) or fn == ".DS_Store":
                continue
            p = Path(dirpath) / fn
            try:
                snap[str(p)] = p.stat().st_mtime
            except OSError:
                continue
    return snap


class HudRuntime:
    def __init__(self, mylife_root: Path, web_dist: Path) -> None:
        self.mylife_root = mylife_root.resolve()
        self.web_dist = web_dist.resolve()
        self.bus = EventBus()
        self._state_lock = threading.Lock()
        self._write_lock = threading.Lock()
        self._state: Dict[str, Any] = compute_hud_state(self.mylife_root)
        self._suppress_watcher_until = 0.0
        self._stop = threading.Event()
        self._watcher_thread = threading.Thread(target=self._watch_loop, daemon=True)
        self._watcher_thread.start()

    def get_state(self, force_refresh: bool = False) -> Dict[str, Any]:
        with self._state_lock:
            if force_refresh:
                self._state = compute_hud_state(self.mylife_root)
            return self._state

    def refresh_and_broadcast(self, toast: Optional[Dict[str, Any]] = None, reason: str = "update") -> Dict[str, Any]:
        with self._state_lock:
            prev = self._state
            new_state = compute_hud_state(self.mylife_root)
            self._state = new_state

        # Detect any level-up automatically!
        prev_lvs = {a["id"]: a["level"] for a in prev.get("attributes", [])}
        level_ups = []
        for a in new_state.get("attributes", []):
            old_lv = prev_lvs.get(a["id"], a["level"])
            if a["level"] > old_lv:
                level_ups.append({"dim": a["id"], "code": a["code"], "zh": a["zh"], "level": a["level"]})

        self.bus.publish(
            "state_updated",
            {
                "reason": reason,
                "generated_at": new_state["generated_at"],
                "toast": toast,
                "level_ups": level_ups,
                "state": new_state,
            },
        )
        return new_state

    def suppress_watcher(self, seconds: float = 1.5) -> None:
        self._suppress_watcher_until = time.time() + seconds

    def _watch_loop(self) -> None:
        cfg = load_config(self.mylife_root)
        pf_root = resolve_finance_root(self.mylife_root, cfg)
        last_ml = _scan_dir_mtimes(self.mylife_root)
        last_pf = _scan_dir_mtimes(pf_root) if pf_root else {}

        while not self._stop.is_set():
            time.sleep(0.7)
            cfg = load_config(self.mylife_root)
            pf_root = resolve_finance_root(self.mylife_root, cfg)
            cur_ml = _scan_dir_mtimes(self.mylife_root)
            cur_pf = _scan_dir_mtimes(pf_root) if pf_root else {}

            ml_changed = cur_ml != last_ml
            pf_changed = cur_pf != last_pf
            if not (ml_changed or pf_changed):
                continue

            changed_paths: List[str] = []
            if ml_changed:
                for k, v in cur_ml.items():
                    if last_ml.get(k) != v:
                        try:
                            changed_paths.append("my-life/" + Path(k).relative_to(self.mylife_root).as_posix())
                        except Exception:
                            pass
                last_ml = cur_ml
            if pf_changed and pf_root:
                for k, v in cur_pf.items():
                    if last_pf.get(k) != v:
                        try:
                            changed_paths.append("personal-finance/" + Path(k).relative_to(pf_root).as_posix())
                        except Exception:
                            pass
                last_pf = cur_pf

            if time.time() < self._suppress_watcher_until:
                continue

            # Filter out purely generated personal-finance assets/charts if csv already triggered
            important = [p for p in changed_paths if not p.startswith("personal-finance/assets/") and not p.endswith("personal-finance/README.md")]
            label_list = important or changed_paths
            if not label_list:
                continue

            source_tag = "双仓实时同步" if (ml_changed and pf_changed) else ("personal-finance 更新" if pf_changed else "my-life 更新")
            short_path = label_list[0]
            toast = {
                "kind": "sync",
                "headline": source_tag,
                "detail": f"检测到变更：{short_path}" + (f" 等 {len(label_list)} 项" if len(label_list) > 1 else ""),
            }
            try:
                self.refresh_and_broadcast(toast=toast, reason="file_watch")
            except Exception as exc:
                print(f"[hud watcher] refresh error: {exc}")

    def stop(self) -> None:
        self._stop.set()


def _git_repo_status(repo_dir: Optional[Path]) -> Dict[str, Any]:
    if repo_dir is None or not repo_dir.exists():
        return {"connected": False}
    try:
        st = subprocess.run(["git", "status", "-sb"], cwd=str(repo_dir), capture_output=True, text=True, encoding="utf-8", errors="replace")
        head = subprocess.run(["git", "log", "-1", "--format=%h %s"], cwd=str(repo_dir), capture_output=True, text=True, encoding="utf-8", errors="replace")
        lines = [ln for ln in st.stdout.splitlines() if ln.strip()]
        branch_line = lines[0] if lines else ""
        dirty_files = lines[1:] if len(lines) > 1 else []
        return {
            "connected": True,
            "path": str(repo_dir),
            "branch": branch_line,
            "dirty_count": len(dirty_files),
            "dirty_files": dirty_files[:15],
            "last_commit": head.stdout.strip(),
        }
    except Exception as e:
        return {"connected": True, "error": str(e)}


def make_handler(runtime: HudRuntime):
    class HudHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: Any) -> None:
            # Quiet static asset logs; show API writes & errors
            if args and isinstance(args[0], str) and ("POST " in args[0] or "PATCH " in args[0]):
                print(f"[hud] {fmt % args}")

        def _cors_headers(self) -> None:
            origin = self.headers.get("Origin", "")
            if origin.startswith("http://localhost:") or origin.startswith("http://127.0.0.1:"):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Content-Type")

        def _send_json(self, data: Any, status: int = 200) -> None:
            body = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._cors_headers()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _read_json_body(self) -> Dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0:
                return {}
            if length > 25 * 1024 * 1024:
                raise ValueError("请求体超过 25MB 上限")
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self) -> None:
            self.send_response(HTTPStatus.NO_CONTENT)
            self._cors_headers()
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path
            qs = urllib.parse.parse_qs(parsed.query)

            if path == "/api/auth/session":
                self._send_json({
                    "mode": "local",
                    "auth_required": False,
                    "authenticated": True,
                    "configured": True,
                })
                return

            if path == "/api/state":
                force = qs.get("refresh", ["0"])[0] == "1"
                self._send_json(runtime.get_state(force_refresh=force))
                return

            if path == "/api/events/stream":
                self._handle_sse()
                return

            if path == "/api/doc":
                rel = qs.get("path", [""])[0]
                doc = safe_read_doc(runtime.mylife_root, rel) if rel else None
                if doc is None:
                    self._send_json({"error": "文档不存在或路径受限"}, status=404)
                else:
                    self._send_json(doc)
                return

            if path == "/api/git/status":
                cfg = load_config(runtime.mylife_root)
                pf_root = resolve_finance_root(runtime.mylife_root, cfg)
                self._send_json(
                    {
                        "my_life": _git_repo_status(runtime.mylife_root),
                        "personal_finance": _git_repo_status(pf_root),
                    }
                )
                return

            # Static frontend SPA serving
            self._serve_static(path)

        def do_POST(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path
            try:
                body = self._read_json_body()
            except Exception as e:
                self._send_json({"error": f"JSON 解析失败: {e}"}, status=400)
                return

            try:
                if path == "/api/events":
                    self._handle_post_event(body)
                elif path == "/api/events/batch":
                    self._handle_post_events_batch(body)
                elif path == "/api/missions/toggle":
                    self._handle_toggle_mission_step(body)
                elif path == "/api/missions":
                    self._handle_add_mission(body)
                elif path == "/api/advice/update":
                    self._handle_update_advice(body)
                elif path == "/api/finance/account":
                    self._handle_finance_account(body)
                elif path == "/api/finance/investment":
                    self._handle_finance_investment(body)
                elif path == "/api/finance/expense":
                    self._handle_finance_expense(body)
                elif path == "/api/import/vivo-export":
                    self._handle_import_vivo_export(body)
                elif path == "/api/import/keep-sync":
                    self._handle_import_keep(body)
                else:
                    self._send_json({"error": f"未知接口: {path}"}, status=404)
            except ValueError as ve:
                self._send_json({"error": str(ve)}, status=400)
            except Exception as exc:
                self._send_json({"error": str(exc)}, status=500)

        def do_PATCH(self) -> None:
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path != "/api/config/baselines":
                self._send_json({"error": "未知接口"}, status=404)
                return
            try:
                body = self._read_json_body()
                cfg = load_config(runtime.mylife_root)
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
                runtime.suppress_watcher(1.5)
                save_config(runtime.mylife_root, cfg)
                state = runtime.refresh_and_broadcast(
                    toast={"kind": "info", "headline": "基线配置已更新", "detail": "角色目标与计算口径已实时生效"},
                    reason="config_patch",
                )
                self._send_json({"ok": True, "baselines": state["baselines"], "state": state})
            except Exception as e:
                self._send_json({"error": str(e)}, status=400)

        def _handle_sse(self) -> None:
            q = runtime.bus.subscribe()
            try:
                self.send_response(HTTPStatus.OK)
                self._cors_headers()
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "keep-alive")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()

                # Send initial connected handshake
                init_payload = json.dumps({"connected": True, "generated_at": runtime.get_state()["generated_at"]})
                self.wfile.write(f"event: connected\ndata: {init_payload}\n\n".encode("utf-8"))
                self.wfile.flush()

                while True:
                    try:
                        msg = q.get(timeout=15.0)
                        self.wfile.write(msg)
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, OSError):
                pass
            finally:
                runtime.bus.unsubscribe(q)

        def _handle_post_event(self, body: Dict[str, Any]) -> None:
            with runtime._write_lock:
                runtime.suppress_watcher(1.5)
                res, toast, _ = action_post_event(runtime.mylife_root, dict(body))
            state = runtime.refresh_and_broadcast(toast=toast, reason="event_post")
            self._send_json({**res, "state": state})

        def _handle_post_events_batch(self, body: Dict[str, Any]) -> None:
            with runtime._write_lock:
                runtime.suppress_watcher(2.0)
                res, toast, _ = action_post_events_batch(runtime.mylife_root, dict(body))
            state = runtime.refresh_and_broadcast(toast=toast, reason="batch_import")
            self._send_json({**res, "state": state})

        def _handle_toggle_mission_step(self, body: Dict[str, Any]) -> None:
            mid = str(body.get("mission_id") or "")
            sid = str(body.get("step_id") or "")
            cfg = load_config(runtime.mylife_root)
            target_m = next((m for m in cfg.get("missions", []) if m.get("id") == mid), None)
            if not target_m:
                raise ValueError(f"找不到任务 {mid}")
            target_s = next((s for s in target_m.get("steps", []) if s.get("id") == sid), None)
            if not target_s:
                raise ValueError(f"找不到任务节点 {sid}")

            new_done = not bool(target_s.get("done"))
            target_s["done"] = new_done
            today_str = date.today().isoformat()
            if new_done:
                target_s["done_date"] = today_str
            else:
                target_s.pop("done_date", None)

            runtime.suppress_watcher(1.5)
            save_config(runtime.mylife_root, cfg)

            toast = None
            if new_done:
                ev, _ = append_event(
                    runtime.mylife_root,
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
                all_done = all(s.get("done") for s in target_m.get("steps", []))
                toast = {
                    "kind": "mission" if all_done else "xp",
                    "headline": "MISSION PASSED!" if all_done else f"{target_m.get('dim','craft').upper()} ▲ +30 XP",
                    "detail": target_m["title"] if all_done else target_s["title"],
                    "xp": 30,
                }
            state = runtime.refresh_and_broadcast(toast=toast, reason="mission_toggle")
            self._send_json({"ok": True, "done": new_done, "state": state})

        def _handle_add_mission(self, body: Dict[str, Any]) -> None:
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
            cfg = load_config(runtime.mylife_root)
            new_m = {
                "id": f"m-{datetime.now().strftime('%Y%m%d%H%M%S')}",
                "title": title,
                "kind": str(body.get("kind") or "side"),
                "dim": str(body.get("dim") or "craft"),
                "deadline": body.get("deadline") or None,
                "status": "active",
                "notes": str(body.get("notes") or "").strip(),
                "steps": steps,
            }
            cfg.setdefault("missions", []).insert(0, new_m)
            runtime.suppress_watcher(1.5)
            save_config(runtime.mylife_root, cfg)
            state = runtime.refresh_and_broadcast(
                toast={"kind": "mission", "headline": "NEW MISSION ACCEPTED", "detail": title},
                reason="mission_add",
            )
            self._send_json({"ok": True, "mission": new_m, "state": state})

        def _handle_update_advice(self, body: Dict[str, Any]) -> None:
            idx = int(body.get("index"))
            new_state = str(body.get("state") or "").strip()
            feedback = str(body.get("feedback") or "").strip()
            runtime.suppress_watcher(1.5)
            updated = update_advice_row(runtime.mylife_root, idx, new_state, feedback, date.today())
            if updated is None:
                raise ValueError(f"找不到台账条目 #{idx}")
            toast = {
                "kind": "xp" if new_state != "待定" else "info",
                "headline": f"台账更新 · {new_state}",
                "detail": updated["advice"][:48],
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="advice_update")
            self._send_json({"ok": True, "updated": updated, "state": state})

        def _handle_finance_account(self, body: Dict[str, Any]) -> None:
            cfg = load_config(runtime.mylife_root)
            pf_root = resolve_finance_root(runtime.mylife_root, cfg)
            if pf_root is None:
                raise ValueError("未找到 ../personal-finance 仓库目录")
            runtime.suppress_watcher(2.5)
            res = append_account(pf_root, body)
            toast = {
                "kind": "xp" if res["inserted"] else "info",
                "headline": "FINANCE · 账户快照已写入" if res["inserted"] else "FINANCE · 重复记录已跳过",
                "detail": f"{body.get('institution', '')} {body.get('account_name', '')}",
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="finance_account")
            self._send_json({"ok": True, **res, "state": state})

        def _handle_finance_investment(self, body: Dict[str, Any]) -> None:
            cfg = load_config(runtime.mylife_root)
            pf_root = resolve_finance_root(runtime.mylife_root, cfg)
            if pf_root is None:
                raise ValueError("未找到 ../personal-finance 仓库目录")
            runtime.suppress_watcher(2.5)
            res = append_investment(pf_root, body)
            if res["inserted"] and body.get("is_dca"):
                append_event(
                    runtime.mylife_root,
                    {
                        "date": str(body.get("date") or date.today().isoformat())[:10],
                        "dim": "discipline",
                        "type": "finance_dca",
                        "note": f"按纪律定投 · {body.get('name', '')}",
                        "source": "hud_finance",
                        "evidence": "finance/README.md",
                    },
                )
            toast = {
                "kind": "xp" if res["inserted"] else "info",
                "headline": "FINANCE · 持仓已写入双仓同步" if res["inserted"] else "FINANCE · 重复持仓已跳过",
                "detail": f"{body.get('institution', '')} {body.get('name', '')}",
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="finance_investment")
            self._send_json({"ok": True, **res, "state": state})

        def _handle_finance_expense(self, body: Dict[str, Any]) -> None:
            cfg = load_config(runtime.mylife_root)
            pf_root = resolve_finance_root(runtime.mylife_root, cfg)
            runtime.suppress_watcher(2.0)
            ref_id = str(body.get("ref_id") or f"exp:{date.today().isoformat()}:{datetime.now().strftime('%H%M%S')}")
            body["ref_id"] = ref_id
            pf_res = None
            if pf_root is not None:
                pf_res = append_expense(pf_root, body)
            # Also mirror a deduplicated behavioral event in my-life if game topup
            cat = str(body.get("category") or "游戏充值")
            if "游戏" in cat:
                amt_cny = pf_res["amount_cny"] if pf_res else float(body.get("amount") or 0)
                append_event(
                    runtime.mylife_root,
                    {
                        "id": f"game_topup:{ref_id}",
                        "date": str(body.get("date") or date.today().isoformat())[:10],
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
            toast = {
                "kind": "warn" if "游戏" in cat else "info",
                "headline": f"游戏预算已扣减 · {body.get('item', '')}" if "游戏" in cat else "支出已记录",
                "detail": "已同步写入 personal-finance 与看板血条",
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="finance_expense")
            self._send_json({"ok": True, "pf_result": pf_res, "state": state})

        def _handle_import_vivo_export(self, body: Dict[str, Any]) -> None:
            filename = str(body.get("filename") or "vivo_export.zip")
            b64 = str(body.get("content_base64") or "")
            password = body.get("password") or None
            dry_run = bool(body.get("dry_run", True))
            if not b64:
                raise ValueError("缺少文件内容 content_base64")
            raw = base64.b64decode(b64)
            cfg = load_config(runtime.mylife_root)
            parsed = parse_vivo_export_bytes(filename, raw, password=password, baselines=cfg.get("baselines"))
            if dry_run:
                self._send_json({"ok": True, "dry_run": True, **parsed})
                return

            runtime.suppress_watcher(2.0)
            inserted_cnt, skipped_cnt = 0, 0
            for ev in parsed["events"]:
                is_daily = str(ev.get("type") or "") in ("steps_hit", "steps_log", "stand_hit", "stand_log", "water_hit", "water_log", "tea_hit", "tea_log")
                _, ok = append_event(runtime.mylife_root, ev, allow_update=is_daily)
                if ok:
                    inserted_cnt += 1
                else:
                    skipped_cnt += 1
            toast = {
                "kind": "xp" if inserted_cnt > 0 else "info",
                "headline": f"VIVO 健康导入 · 新增 {inserted_cnt} 条",
                "detail": f"来自 {filename}（跳过重复 {skipped_cnt} 条）",
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="vivo_import")
            self._send_json({"ok": True, "dry_run": False, "inserted": inserted_cnt, "skipped": skipped_cnt, "state": state})

        def _handle_import_keep(self, body: Dict[str, Any]) -> None:
            account = str(body.get("account") or "").strip()
            password = str(body.get("password") or "").strip()
            dry_run = bool(body.get("dry_run", False))
            cache_path = runtime.mylife_root / "hud" / ".runtime" / "keep_session.json"
            res = sync_from_keep(account, password, cache_path)
            if dry_run:
                self._send_json({"ok": True, "dry_run": True, **res})
                return

            runtime.suppress_watcher(2.0)
            inserted_cnt, skipped_cnt = 0, 0
            for ev in res["events"]:
                _, ok = append_event(runtime.mylife_root, ev)
                if ok:
                    inserted_cnt += 1
                else:
                    skipped_cnt += 1
            toast = {
                "kind": "xp" if inserted_cnt > 0 else "info",
                "headline": f"KEEP 同步完成 · 新增 {inserted_cnt} 条运动",
                "detail": f"vivo 健康 → Keep 桥接（跳过重复 {skipped_cnt} 条）",
            }
            state = runtime.refresh_and_broadcast(toast=toast, reason="keep_sync")
            self._send_json({"ok": True, "inserted": inserted_cnt, "skipped": skipped_cnt, "state": state})

        def _serve_static(self, req_path: str) -> None:
            dist = runtime.web_dist
            if not dist.exists():
                msg = (
                    "VICE LIFE HUD 前端尚未构建。请运行:\n"
                    "  cd hud/web && npm install && npm run build\n"
                    "或直接运行 ./tools/start_hud.sh"
                ).encode("utf-8")
                self.send_response(HTTPStatus.SERVICE_UNAVAILABLE)
                self.send_header("Content-Type", "text/plain; charset=utf-8")
                self.send_header("Content-Length", str(len(msg)))
                self.end_headers()
                self.wfile.write(msg)
                return

            rel = req_path.lstrip("/") or "index.html"
            candidate = (dist / rel).resolve()
            if dist not in candidate.parents and candidate != dist:
                candidate = dist / "index.html"
            if not candidate.is_file():
                candidate = dist / "index.html"

            ctype = MIME_OVERRIDES.get(candidate.suffix.lower()) or mimetypes.guess_type(str(candidate))[0]
            data = candidate.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", (ctype or "application/octet-stream") + ("; charset=utf-8" if (ctype or "").startswith(("text/", "application/javascript", "application/json", "image/svg")) else ""))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return HudHandler


def run_server(mylife_root: Path, port: int = 8765, open_browser: bool = True) -> None:
    web_dist = mylife_root / "hud" / "web" / "dist"
    runtime = HudRuntime(mylife_root, web_dist)
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(runtime))
    server.daemon_threads = True
    url = f"http://127.0.0.1:{port}"
    print(f"======================================================")
    print(f"  VICE LIFE HUD · 实时游戏化人生控制台")
    print(f"  地址: {url}")
    print(f"  监听: {mylife_root}")
    pf_info = runtime.get_state()["repos"]
    if pf_info["personal_finance_connected"]:
        print(f"  联动: {pf_info['personal_finance_path']} (双仓实时同步)")
    else:
        print(f"  联动: 未检测到 ../personal-finance（仅单仓运行）")
    print(f"  按 Ctrl+C 停止服务")
    print(f"======================================================")
    if open_browser:
        threading.Timer(0.6, lambda: _open_url(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[hud] 正在停止实时服务...")
    finally:
        runtime.stop()
        server.shutdown()


def _open_url(url: str) -> None:
    import webbrowser
    try:
        webbrowser.open(url)
    except Exception:
        pass
