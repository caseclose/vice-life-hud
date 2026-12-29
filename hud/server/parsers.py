"""Parsers and writers for my-life Markdown archives and metrics/ event stream."""
from __future__ import annotations

import json
import os
import re
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .tz import now_local

PLACEHOLDER_RE = re.compile(r"^[（(][^）)]*回填[^）)]*[）)]$")
DUE_MARK_RE = re.compile(r"[（(]?\s*(\d{4})-(\d{1,2})\s*回填")
ADVICE_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
OPEN_ADVICE_STATES = {"待定", "待观察", ""}

EXTERNAL_THOUGHT_PREFIXES = ("一份关于", "视频笔记", "播客笔记")


def count_words(text: str) -> int:
    cjk = len(re.findall(r"[\u4e00-\u9fff]", text))
    words = len(re.findall(r"[a-zA-Z0-9]+", text))
    return cjk + words


def doc_title(text: str, fallback: str) -> str:
    m = re.search(r"^#\s+(.+)$", text, re.M)
    return m.group(1).strip() if m else fallback


def clean_md_inline(s: str) -> str:
    s = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"https?://\S+", "", s)
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = re.sub(r"^>\s*", "", s)
    s = re.sub(r"^[-*+]\s+(\[[ xX]\]\s*)?", "", s)
    s = re.sub(r"^\d+\.\s+", "", s)
    return re.sub(r"\s+", " ", s).strip()


def first_excerpt(text: str, max_len: int = 120) -> str:
    fallback = ""
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith("---") or s.startswith("|") or s.startswith("```"):
            continue
        cleaned = clean_md_inline(s)
        if not cleaned:
            continue
        if not fallback:
            fallback = cleaned
        if re.match(r"^[（(]\d{4}-\d{2}-\d{2}[^）)]*[）)]$", cleaned):
            continue
        return cleaned[:max_len] + ("…" if len(cleaned) > max_len else "")
    return fallback[:max_len] + ("…" if len(fallback) > max_len else "")


def parse_h2_sections(text: str) -> Dict[str, str]:
    out: Dict[str, List[str]] = {}
    cur: Optional[str] = None
    for line in text.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", line)
        if m:
            cur = m.group(1)
            out[cur] = []
        elif cur is not None:
            out[cur].append(line)
    return {k: "\n".join(v).strip() for k, v in out.items()}


def _is_backfill_blank(body: str) -> bool:
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
    if not lines:
        return True
    return all(PLACEHOLDER_RE.match(ln.lstrip("-* ").strip()) for ln in lines)


def parse_md_table(text: str, header_contains: Optional[str] = None) -> List[List[str]]:
    rows: List[List[str]] = []
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        ln = lines[i].strip()
        if ln.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:\-|]+\|$", lines[i + 1].strip()):
            header = [c.strip() for c in ln.strip("|").split("|")]
            if header_contains is None or any(header_contains in h for h in header):
                j = i + 2
                while j < len(lines) and lines[j].strip().startswith("|"):
                    cells = [c.strip() for c in lines[j].strip().strip("|").split("|")]
                    if any(cells):
                        rows.append(cells)
                    j += 1
                if header_contains is not None:
                    return rows
                i = j
                continue
        i += 1
    return rows


def load_config(root: Path) -> Dict[str, Any]:
    cfg_path = root / "metrics" / "config.json"
    if not cfg_path.exists():
        return {
            "profile": {"name": "Alex", "handle": "@alex", "subtitle": "", "motto": ""},
            "repos": {"personal_finance_path": "./sample-finance"},
            "baselines": {
                "sleep_target_hours": 7.0,
                "sleep_ideal_hours": 7.5,
                "weekly_workout_target": 3,
                "weekly_workout_minutes_target": 100,
                "game_monthly_cap_cny": 1000,
                "monthly_essential_expense_cny": 5000,
                "monthly_essential_expense_calibrated": False,
                "weight_baseline_kg": None,
                "weight_target_kg": None,
                "waist_baseline_cm": None,
            },
            "xp_rules": {"level_base": 100, "level_step": 25, "events": {}},
            "missions": [],
        }
    return json.loads(cfg_path.read_text(encoding="utf-8"))


def save_config(root: Path, cfg: Dict[str, Any]) -> None:
    cfg_path = root / "metrics" / "config.json"
    cfg_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = cfg_path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, cfg_path)


def load_events(root: Path) -> List[Dict[str, Any]]:
    metrics_dir = root / "metrics"
    if not metrics_dir.exists():
        return []
    events: List[Dict[str, Any]] = []
    seen_ids = {}
    for p in sorted(metrics_dir.glob("events-*.jsonl")):
        for idx, raw in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            line = raw.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(ev, dict):
                continue
            ev.setdefault("_file", p.relative_to(root).as_posix())
            ev.setdefault("_line", idx)
            ev_id = ev.get("id")
            if ev_id:
                if ev_id in seen_ids:
                    events[seen_ids[ev_id]] = ev
                else:
                    seen_ids[ev_id] = len(events)
                    events.append(ev)
            else:
                events.append(ev)
    events.sort(key=lambda e: (str(e.get("date", "")), str(e.get("ts", ""))))
    return events


def append_event(root: Path, event: Dict[str, Any], allow_update: bool = False) -> Tuple[Dict[str, Any], bool]:
    """Append a factual event to metrics/events-YYYY.jsonl. Returns (event, inserted).

    When allow_update=True (e.g. canonical daily summary events like water/steps/stand),
    a changed value/type for the same id is appended cleanly so append-only load_events()
    resolves to the latest daily total without double-counting XP.
    """
    now = now_local()
    ev_date = str(event.get("date") or now.date().isoformat())[:10]
    year = ev_date[:4] if re.match(r"^\d{4}$", ev_date[:4]) else str(now.year)
    ev_id = str(event.get("id") or f"{ev_date}:{event.get('type', 'note')}:{now.strftime('%H%M%S%f')[:9]}")

    existing = load_events(root)
    prev = next((e for e in existing if e.get("id") == ev_id), None)
    if prev is not None:
        if not allow_update:
            return prev, False
        if prev.get("type") == event.get("type") and prev.get("value") == event.get("value"):
            return prev, False

    record: Dict[str, Any] = {
        "id": ev_id,
        "ts": str(event.get("ts") or now.isoformat(timespec="seconds")),
        "date": ev_date,
        "dim": str(event.get("dim") or "physique"),
        "type": str(event.get("type") or "workout_short"),
        "value": event.get("value"),
        "unit": event.get("unit") or "",
        "note": str(event.get("note") or "").strip(),
        "tags": event.get("tags") if isinstance(event.get("tags"), list) else [],
        "source": str(event.get("source") or "hud_quick"),
        "evidence": str(event.get("evidence") or ""),
    }
    if event.get("meta") and isinstance(event.get("meta"), dict):
        record["meta"] = event["meta"]

    target = root / "metrics" / f"events-{year}.jsonl"
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record, True


def parse_journals(root: Path) -> List[Dict[str, Any]]:
    jdir = root / "journal"
    if not jdir.exists():
        return []
    entries: List[Dict[str, Any]] = []
    for p in sorted(jdir.rglob("*.md")):
        if not re.match(r"^\d{4}-\d{2}-\d{2}\.md$", p.name):
            continue
        text = p.read_text(encoding="utf-8")
        d_str = p.stem
        rel = p.relative_to(root).as_posix()
        entries.append(
            {
                "date": d_str,
                "title": doc_title(text, d_str),
                "words": count_words(text),
                "excerpt": first_excerpt(text, 140),
                "path": rel,
                "mtime": p.stat().st_mtime,
                "content": text,
            }
        )
    entries.sort(key=lambda x: x["date"], reverse=True)
    return entries


def parse_decisions(root: Path, today: date) -> List[Dict[str, Any]]:
    ddir = root / "decisions"
    if not ddir.exists():
        return []
    out: List[Dict[str, Any]] = []
    for p in sorted(ddir.rglob("*.md")):
        if p.name == "README.md":
            continue
        text = p.read_text(encoding="utf-8")
        sec = parse_h2_sections(text)
        m_date = re.search(r"^-\s*日期：\s*(\d{4}-\d{2}-\d{2})", text, re.M)
        m_status = re.search(r"^-\s*状态：\s*(.+)$", text, re.M)
        d_str = m_date.group(1) if m_date else p.name[:10]
        status = m_status.group(1).strip() if m_status else ""
        result_body = sec.get("实际结果", "")
        rethink_body = sec.get("如果重来", "")
        m_due = DUE_MARK_RE.search(result_body)
        due = (int(m_due.group(1)), int(m_due.group(2))) if m_due else None
        due_str = f"{due[0]}-{due[1]:02d}" if due else None

        filled = not _is_backfill_blank(result_body)
        if "放弃" in status:
            backfill_state = "abandoned"
            months_gap = None
        elif filled:
            backfill_state = "done"
            months_gap = None
        elif due is None:
            backfill_state = "unknown"
            months_gap = None
        else:
            months_gap = (due[0] - today.year) * 12 + (due[1] - today.month)
            if months_gap < 0:
                backfill_state = "overdue"
            elif months_gap == 0:
                backfill_state = "due_now"
            else:
                backfill_state = "pending"

        out.append(
            {
                "date": d_str,
                "title": doc_title(text, p.stem),
                "status": status,
                "due": due_str,
                "months_gap": months_gap,
                "backfill_state": backfill_state,
                "rethink_filled": not _is_backfill_blank(rethink_body),
                "excerpt": first_excerpt(sec.get("选了哪个，为什么", "") or sec.get("背景", "") or text, 130),
                "words": count_words(text),
                "path": p.relative_to(root).as_posix(),
                "content": text,
            }
        )
    out.sort(key=lambda x: x["date"], reverse=True)
    return out


def parse_thoughts(root: Path) -> List[Dict[str, Any]]:
    tdir = root / "thoughts"
    if not tdir.exists():
        return []
    out: List[Dict[str, Any]] = []
    for p in sorted(tdir.glob("*.md")):
        if p.name in ("README.md", "AI建议台账.md"):
            continue
        text = p.read_text(encoding="utf-8")
        title = doc_title(text, p.stem)
        is_external = p.stem.startswith(EXTERNAL_THOUGHT_PREFIXES)
        m_date = re.search(r"(20\d{2}-\d{2}-\d{2})", text)
        out.append(
            {
                "title": title,
                "slug": p.stem,
                "is_external": is_external,
                "date": m_date.group(1) if m_date else "",
                "words": count_words(text),
                "excerpt": first_excerpt(text, 140),
                "path": p.relative_to(root).as_posix(),
                "mtime": p.stat().st_mtime,
                "content": text,
            }
        )
    out.sort(key=lambda x: (x["date"] or "0000-00-00", x["mtime"]), reverse=True)
    return out


def parse_advice_ledger(root: Path, today: date) -> List[Dict[str, Any]]:
    ledger = root / "thoughts" / "AI建议台账.md"
    if not ledger.exists():
        return []
    rows: List[Dict[str, Any]] = []
    idx = 0
    for line_no, raw in enumerate(ledger.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 4 or not ADVICE_DATE_RE.match(cells[0]):
            continue
        d_str = cells[0]
        try:
            age = (today - date.fromisoformat(d_str)).days
        except ValueError:
            age = 0
        state = cells[3]
        is_open = state in OPEN_ADVICE_STATES
        rows.append(
            {
                "index": idx,
                "line_no": line_no,
                "date": d_str,
                "advice": cells[1],
                "source": cells[2] if len(cells) > 2 else "",
                "state": state or "待定",
                "result": cells[4] if len(cells) > 4 else "",
                "age_days": age,
                "is_open": is_open,
                "is_overdue": is_open and age >= 14,
            }
        )
        idx += 1
    return rows


def update_advice_row(
    root: Path, index: int, new_state: str, feedback_note: str, today: date
) -> Optional[Dict[str, Any]]:
    """Update only state & result columns in thoughts/AI建议台账.md, preserving original advice text."""
    allowed = {"待定", "已采纳", "未采纳", "已失效"}
    if new_state not in allowed:
        raise ValueError(f"非法状态: {new_state}，仅允许 {sorted(allowed)}")

    ledger = root / "thoughts" / "AI建议台账.md"
    if not ledger.exists():
        return None
    lines = ledger.read_text(encoding="utf-8").splitlines()
    cur_idx = 0
    updated_item = None
    for i, raw in enumerate(lines):
        s = raw.strip()
        if not s.startswith("|"):
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        if len(cells) < 4 or not ADVICE_DATE_RE.match(cells[0]):
            continue
        if cur_idx == index:
            while len(cells) < 5:
                cells.append("")
            old_result = cells[4].strip()
            clean_note = feedback_note.replace("|", "｜").replace("\n", " ").strip()
            if clean_note:
                dated = f"{today.isoformat()} {clean_note}"
                cells[4] = f"{old_result}；{dated}" if old_result else dated
            cells[3] = new_state
            lines[i] = "| " + " | ".join(cells[:5]) + " |"
            updated_item = {
                "index": index,
                "date": cells[0],
                "advice": cells[1],
                "source": cells[2],
                "state": cells[3],
                "result": cells[4],
            }
            break
        cur_idx += 1

    if updated_item is None:
        return None
    ledger.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return updated_item


def parse_milestones(root: Path) -> List[Dict[str, Any]]:
    p = root / "growth" / "milestones.md"
    if not p.exists():
        return []
    rows = parse_md_table(p.read_text(encoding="utf-8"), header_contains="事件")
    out = []
    for cells in rows:
        if len(cells) >= 3:
            out.append(
                {
                    "date": cells[0],
                    "event": clean_md_inline(cells[1]),
                    "meaning": clean_md_inline(cells[2]),
                    "path": "growth/milestones.md",
                }
            )
    out.sort(key=lambda x: x["date"], reverse=True)
    return out


def parse_values(root: Path) -> List[Dict[str, Any]]:
    vdir = root / "values"
    if not vdir.exists():
        return []
    out = []
    for p in sorted(vdir.glob("*.md")):
        text = p.read_text(encoding="utf-8")
        out.append(
            {
                "title": doc_title(text, p.stem),
                "slug": p.stem,
                "words": count_words(text),
                "excerpt": first_excerpt(text, 140),
                "path": p.relative_to(root).as_posix(),
                "content": text,
            }
        )
    return out


def parse_work(root: Path) -> Dict[str, Any]:
    p = root / "work" / "README.md"
    if not p.exists():
        return {"papers": [], "internships": [], "education": [], "honors": [], "stack": [], "path": "work/README.md", "content": ""}
    text = p.read_text(encoding="utf-8")
    sec = parse_h2_sections(text)

    papers = []
    for cells in parse_md_table(sec.get("论文", "")):
        if len(cells) >= 3:
            papers.append({"title": clean_md_inline(cells[0]), "role": cells[1], "status": cells[2]})

    internships = []
    for cells in parse_md_table(sec.get("实习", "")):
        if len(cells) >= 3:
            internships.append({"period": cells[0], "org": cells[1], "summary": clean_md_inline(cells[2])})

    education = []
    for cells in parse_md_table(sec.get("教育", "")):
        if len(cells) >= 4:
            education.append({"period": cells[0], "school": cells[1], "major": cells[2], "note": cells[3]})

    honors = [
        clean_md_inline(ln)
        for ln in sec.get("竞赛与荣誉", "").splitlines()
        if ln.strip().startswith("-")
    ]
    stack = [
        clean_md_inline(ln)
        for ln in sec.get("技术栈", "").splitlines()
        if ln.strip().startswith("-")
    ]
    return {
        "title": doc_title(text, "职业与科研"),
        "papers": papers,
        "internships": internships,
        "education": education,
        "honors": honors,
        "stack": stack,
        "words": count_words(text),
        "path": "work/README.md",
        "content": text,
    }


def build_heatmap(journals: List[Dict[str, Any]], events: List[Dict[str, Any]], today: date, days: int = 182) -> List[Dict[str, Any]]:
    j_map: Dict[str, Dict[str, Any]] = {}
    for j in journals:
        j_map[j["date"]] = j
    ev_counts: Dict[str, int] = {}
    for e in events:
        d = str(e.get("date", ""))[:10]
        if d:
            ev_counts[d] = ev_counts.get(d, 0) + 1

    start = today - timedelta(days=days - 1)
    cells = []
    cur = start
    while cur <= today:
        ds = cur.isoformat()
        j = j_map.get(ds)
        words = j["words"] if j else 0
        ec = ev_counts.get(ds, 0)
        level = 0
        if words >= 800 or ec >= 4:
            level = 4
        elif words >= 350 or ec >= 2:
            level = 3
        elif words >= 120 or ec >= 1:
            level = 2
        elif words > 0:
            level = 1
        cells.append(
            {
                "date": ds,
                "weekday": cur.weekday(),
                "words": words,
                "events": ec,
                "level": level,
                "journal_path": j["path"] if j else None,
            }
        )
        cur += timedelta(days=1)
    return cells


def safe_read_doc(root: Path, rel_path: str) -> Optional[Dict[str, Any]]:
    target = (root / rel_path).resolve()
    root_res = root.resolve()
    if root_res not in target.parents or not target.is_file() or target.suffix.lower() != ".md":
        return None
    text = target.read_text(encoding="utf-8")
    return {
        "path": target.relative_to(root_res).as_posix(),
        "title": doc_title(text, target.stem),
        "words": count_words(text),
        "content": text,
    }
