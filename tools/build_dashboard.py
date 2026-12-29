#!/usr/bin/env python3
"""生成 my-life 本地可视化仪表盘。

用法: python3 tools/build_dashboard.py
输出: dashboard/index.html（自包含单文件，无外部依赖，不联网，仅本地打开）

交互：
- 点击热力图任意有记录的格子、日记、思考随笔、决策、价值观或职业索引，在阅读器弹窗查看全文
- 支持 ⌘K / / 全局全文搜索、思考随笔即时筛选与排序、热力图近一年/近半年切换、阅读器字号与上下篇翻页
- 支持浅色（暖纸松烟）/ 深色（玄墨月白）双主题

数据来源（全部本地读取，不联网）:
- journal/**/*.md        写作热力图、连续天数、日记流与字数统计
- thoughts/*.md          思考随笔阅览室与字数统计
- decisions/**/*.md      决策日志（含状态与回填时间解析）
- values/*.md            原则与世界观
- work/README.md         职业与科研索引
- growth/milestones.md   人生里程碑时间线
"""
import html
import json
import re
import subprocess
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dashboard" / "index.html"

WEEKDAYS_ZH = ("周一", "周二", "周三", "周四", "周五", "周六", "周日")
PLACEHOLDER_RE = re.compile(r"^[（(][^）)]*回填[^）)]*[）)]$")
DUE_MARK_RE = re.compile(r"[（(]?\s*(\d{4})-(\d{1,2})\s*回填")
ADVICE_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _git_snapshot():
    """一次读完「每个路径的最后提交时间」和「有未提交改动的路径」。

    逐文件查 git 是每个文件两次子进程（二十来个文件就是四十次），仓库一大就明显变慢。
    这里合并成两次调用：git log 从新到旧，某路径第一次出现即它的最后一次提交。
    """
    commit_ts = {}
    log = subprocess.run(
        ["git", "-c", "core.quotepath=false", "log", "--format=%x00%ct", "--name-only"],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if log.returncode == 0:
        for block in log.stdout.split("\0")[1:]:
            head, _, paths = block.partition("\n")
            try:
                ts = int(head.strip())
            except ValueError:
                continue
            for line in paths.splitlines():
                path = line.strip()
                if path and path not in commit_ts:
                    commit_ts[path] = ts

    dirty = set()
    status = subprocess.run(
        ["git", "-c", "core.quotepath=false", "status", "--porcelain"],
        cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if status.returncode == 0:
        for line in status.stdout.splitlines():
            if len(line) > 3:  # 跳过 "XY " 状态位；重命名取 "a -> b" 的后半
                dirty.add(line[3:].split(" -> ")[-1].strip())
    return commit_ts, dirty


_GIT = None


def file_ts(p: Path) -> float:
    """文件的最后更新时间。

    已提交且工作区未改动的文件用 git 最后提交时间——换新机器 clone 后依然准确；
    有未提交改动或尚未跟踪的文件退回 mtime。
    """
    global _GIT
    if not p.exists():
        return 0
    if _GIT is None:
        _GIT = _git_snapshot()
    commit_ts, dirty = _GIT
    rel = p.relative_to(ROOT).as_posix()
    if rel in commit_ts and rel not in dirty:
        return commit_ts[rel]
    return p.stat().st_mtime


def count_words(text: str) -> int:
    cjk = len(re.findall(r"[\u4e00-\u9fff]", text))
    words = len(re.findall(r"[a-zA-Z0-9]+", text))
    return cjk + words


def read_minutes(words: int) -> int:
    return max(1, round(words / 380))


def doc_title(text: str, fallback: str) -> str:
    """取文件第一个一级标题作为展示标题。"""
    m = re.search(r"^#\s+(.+)$", text, re.M)
    return m.group(1).strip() if m else fallback


def clean_md_inline(s: str) -> str:
    """将行内 Markdown 语法清洗为纯文本，用于摘要预览。"""
    s = re.sub(r"!\[([^\]]*)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = re.sub(r"https?://\S+", "", s)
    s = re.sub(r"`([^`]+)`", r"\1", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"\*([^*]+)\*", r"\1", s)
    s = re.sub(r"\$\$([^$]+)\$\$", "", s)
    s = re.sub(r"\$([^$\n]+)\$", r"\1", s)
    s = re.sub(r"^>\s*", "", s)
    s = re.sub(r"^[-*+]\s+(\[[ xX]\]\s*)?", "", s)
    s = re.sub(r"^\d+\.\s+", "", s)
    s = re.sub(r"[（(]\s*[)）]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def parse_h2_sections(text: str) -> dict:
    """按二级标题切块，返回 {标题: 正文}。"""
    out, cur = {}, None
    for line in text.splitlines():
        m = re.match(r"^##\s+(.+?)\s*$", line)
        if m:
            cur = m.group(1)
            out[cur] = []
        elif cur is not None:
            out[cur].append(line)
    return {k: "\n".join(v).strip() for k, v in out.items()}


def first_meaningful_text(block: str, max_len: int = 110) -> str:
    """从一段 Markdown 中提取首段可读纯文本摘要。"""
    in_code = False
    in_math = False
    paras = []
    cur = []

    def flush():
        if cur:
            joined = " ".join(cur).strip()
            if joined:
                paras.append(joined)
            cur.clear()

    for raw in block.splitlines():
        s = raw.strip()
        if s.startswith("```"):
            in_code = not in_code
            flush()
            continue
        if in_code:
            continue
        if s.startswith("$$"):
            if not (len(s) > 4 and s.endswith("$$")):
                in_math = not in_math
            flush()
            continue
        if in_math:
            continue
        if not s:
            flush()
            continue
        if re.match(r"^#{1,6}\s+", s) or re.match(r"^(-{3,}|\*{3,})$", s):
            flush()
            continue
        if s.startswith("|") and s.endswith("|"):
            flush()
            continue
        cleaned = clean_md_inline(s)
        if not cleaned:
            continue
        # 跳过纯元信息行（如决策页首的 "- 日期：..." / "- 状态：..."）
        if re.match(r"^(日期|状态)[：:]", cleaned):
            continue
        cur.append(cleaned)
        if sum(len(x) for x in cur) >= max_len:
            flush()
            break
    flush()

    if not paras:
        return ""
    summary = paras[0]
    if len(summary) < 32 and len(paras) > 1:
        summary = f"{summary} {paras[1]}"
    if len(summary) > max_len:
        summary = summary[:max_len].rstrip("，,、；;：: ") + "…"
    return summary


def extract_excerpt(text: str, preferred_sections=(), max_len: int = 110) -> str:
    sections = parse_h2_sections(text)
    for sec_name in preferred_sections:
        for k, body in sections.items():
            if sec_name in k:
                ex = first_meaningful_text(body, max_len=max_len)
                if ex:
                    return ex
    return first_meaningful_text(text, max_len=max_len)


def collect_journal():
    entries = {}
    base = ROOT / "journal"
    if not base.exists():
        return entries
    for p in sorted(base.rglob("*.md")):
        m = re.search(r"(\d{4})-(\d{2})-(\d{2})", p.name)
        if not m:
            continue
        d = date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        text = p.read_text(encoding="utf-8")
        words = count_words(text)
        entries[d] = {
            "date": d.isoformat(),
            "weekday": WEEKDAYS_ZH[d.weekday()],
            "title": doc_title(text, f"{d.isoformat()} {WEEKDAYS_ZH[d.weekday()]}"),
            "words": words,
            "read_min": read_minutes(words),
            "excerpt": extract_excerpt(text, max_len=125),
            "path": p.relative_to(ROOT).as_posix(),
            "text": text,
            "ts": file_ts(p),
        }
    return entries


def streak_info(days_set):
    days = sorted(days_set)
    longest = cur = 0
    prev = None
    for d in days:
        cur = cur + 1 if prev and (d - prev).days == 1 else 1
        longest = max(longest, cur)
        prev = d
    current = 0
    d = date.today()
    today_done = d in days_set
    if not today_done:
        d -= timedelta(days=1)  # 今天还没写不算断
    while d in days_set:
        current += 1
        d -= timedelta(days=1)
    return current, longest, today_done


def parse_table(md_text, header_marker):
    """解析 markdown 表格，返回 list[dict]，表头来自文件。"""
    lines = md_text.splitlines()
    for i, line in enumerate(lines):
        if header_marker in line and line.strip().startswith("|"):
            headers = [c.strip() for c in line.strip().strip("|").split("|")]
            rows = []
            for row in lines[i + 2:]:
                if not row.strip().startswith("|"):
                    break
                cells = [c.strip() for c in row.strip().strip("|").split("|")]
                if any(cells):
                    rows.append(dict(zip(headers, cells)))
            return rows
    return []


def collect_milestones():
    p = ROOT / "growth" / "milestones.md"
    if not p.exists():
        return []
    rows = parse_table(p.read_text(encoding="utf-8"), "日期")
    for r in rows:
        r.pop("", None)
    return rows


def parse_advice_stats(text: str):
    """如果是 AI 建议台账，统计待定与已采纳数量。"""
    counts = {"待定": 0, "已采纳": 0, "未采纳": 0, "已失效": 0}
    matched = 0
    for line in text.splitlines():
        s = line.strip()
        if not s.startswith("|"):
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        if len(cells) < 4 or not ADVICE_DATE_RE.match(cells[0]):
            continue
        matched += 1
        st = cells[3]
        if st in ("待定", "待观察", ""):
            counts["待定"] += 1
        elif st in counts:
            counts[st] += 1
    return counts if matched > 0 else None


def collect_thoughts():
    out = []
    base = ROOT / "thoughts"
    if not base.exists():
        return out
    for p in sorted(base.glob("*.md")):
        if p.name == "README.md":
            continue
        text = p.read_text(encoding="utf-8")
        ts = file_ts(p)
        words = count_words(text)
        advice_stats = parse_advice_stats(text) if "台账" in p.stem else None
        badge = ""
        if advice_stats:
            badge = f"已采纳 {advice_stats['已采纳']} · 待定 {advice_stats['待定']}"
        out.append({
            "id": p.stem,
            "title": doc_title(text, p.stem),
            "path": p.relative_to(ROOT).as_posix(),
            "mtime": datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M"),
            "date": datetime.fromtimestamp(ts).strftime("%Y-%m-%d"),
            "ts": ts,
            "words": words,
            "read_min": read_minutes(words),
            "excerpt": extract_excerpt(text, ("当前结论",), max_len=108),
            "badge": badge,
            "text": text,
        })
    return out


def _is_backfill_blank(body: str) -> bool:
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
    if not lines:
        return True
    return all(PLACEHOLDER_RE.match(ln.lstrip("-* ").strip()) for ln in lines)


def collect_decisions():
    """收集决策日志，并解析日期、状态与回填到期情况（口径对齐 check_backfill.py）。"""
    base = ROOT / "decisions"
    if not base.exists():
        return []
    today = date.today()
    out = []
    for p in sorted(base.rglob("*.md")):
        if p.name == "README.md":
            continue
        text = p.read_text(encoding="utf-8")
        ts = file_ts(p)
        words = count_words(text)
        sec = parse_h2_sections(text)

        m_date = re.search(r"^-\s*日期[：:]\s*(\d{4}-\d{2}-\d{2})", text, re.M)
        dec_date = m_date.group(1) if m_date else datetime.fromtimestamp(ts).strftime("%Y-%m-%d")

        m_status = re.search(r"^-\s*状态[：:]\s*(.+)$", text, re.M)
        raw_status = m_status.group(1).strip() if m_status else "记录中"
        short_status = re.split(r"[（(]", raw_status)[0].strip() or raw_status

        result_body = sec.get("实际结果", "")
        m_due = DUE_MARK_RE.search(result_body)
        due = (int(m_due.group(1)), int(m_due.group(2))) if m_due else None

        if "放弃" in raw_status or "关闭" in raw_status:
            status_kind = "closed"
        elif "执行" in raw_status:
            status_kind = "active"
        else:
            status_kind = "neutral"

        if "放弃" in raw_status:
            bf_label, bf_kind = "已放弃", "muted"
        elif not _is_backfill_blank(result_body):
            bf_label, bf_kind = "已回填", "done"
        elif due is None:
            bf_label, bf_kind = "缺回填时间", "warn"
        else:
            gap = (due[0] - today.year) * 12 + (due[1] - today.month)
            due_str = f"{due[0]}-{due[1]:02d}"
            if gap < 0:
                bf_label, bf_kind = f"逾期 · {due_str} 回填", "warn"
            elif gap == 0:
                bf_label, bf_kind = f"本月到期 · {due_str}", "due"
            else:
                bf_label, bf_kind = f"{due_str} 回填", "pending"

        out.append({
            "title": doc_title(text, p.stem),
            "path": p.relative_to(ROOT).as_posix(),
            "date": dec_date,
            "mtime": datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M"),
            "ts": ts,
            "words": words,
            "read_min": read_minutes(words),
            "status": short_status,
            "status_full": raw_status,
            "status_kind": status_kind,
            "backfill_label": bf_label,
            "backfill_kind": bf_kind,
            "excerpt": extract_excerpt(text, ("选了哪个", "本次讨论的结论", "背景"), max_len=96),
            "text": text,
        })
    out.sort(key=lambda d: (d["date"], d["ts"]), reverse=True)
    return out


def collect_docs(subdir, skip=(), keep_index=False):
    """收集某个目录下的 markdown 文档。"""
    base = ROOT / subdir
    if not base.exists():
        return []
    out = []
    for p in sorted(base.rglob("*.md")):
        if p.name in skip or (p.name == "README.md" and not keep_index):
            continue
        text = p.read_text(encoding="utf-8")
        ts = file_ts(p)
        words = count_words(text)
        out.append({
            "title": doc_title(text, p.stem),
            "path": p.relative_to(ROOT).as_posix(),
            "mtime": datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M"),
            "date": datetime.fromtimestamp(ts).strftime("%Y-%m-%d"),
            "ts": ts,
            "words": words,
            "read_min": read_minutes(words),
            "excerpt": extract_excerpt(text, max_len=92),
            "text": text,
        })
    return out


def extract_values_quote(values_docs):
    """从 values/worldview.md 动态提取最具代表性的个人引言。"""
    for d in values_docs:
        if d["path"].endswith("worldview.md"):
            sec = parse_h2_sections(d["text"])
            for key in ("什么是好的生活", "人为什么活着"):
                body = sec.get(key, "")
                m = re.search(r"^>\s*(.+)$", body, re.M)
                if m:
                    return clean_md_inline(m.group(1))
            m = re.search(r"^>\s*(.+)$", d["text"], re.M)
            if m:
                return clean_md_inline(m.group(1))
    return ""


def extract_work_chips(work_docs):
    """从 work/README.md 动态提取表格计数，作为索引卡片的轻量标签。"""
    if not work_docs:
        return []
    text = work_docs[0]["text"]
    sec = parse_h2_sections(text)
    chips = []
    mapping = [("教育", "段教育"), ("实习", "段实习"), ("论文", "项论文")]
    for title, suffix in mapping:
        body = sec.get(title, "")
        if not body:
            continue
        rows = [
            ln for ln in body.splitlines()
            if ln.strip().startswith("|")
            and not re.match(r"^\|\s*:?-{2,}", ln.strip())
        ]
        count = max(0, len(rows) - 1)  # 扣掉表头
        if count:
            chips.append(f"{count} {suffix}")
    return chips


def heatmap_html(entries, other_words, day_docs):
    """GitHub 风格近一年热力图（纯 HTML/CSS，有日记或随笔的格子皆可点击）。

    entries: 日记 {date: {...}}；other_words: 思考随笔按修改日期聚合的字数 {date: int}；
    day_docs: 每日关联文档列表 {iso_date: [doc_path, ...]}。
    滚动窗口：最近 365 天（对齐到周一），只画到今天，本周未来日期不显示格子。
    每列附带 data-week-idx，支持前端无缝切换「近一年 / 近半年」。
    """
    end = date.today()
    start = end - timedelta(days=364)
    start -= timedelta(days=start.weekday())
    weeks = []
    months = []
    d = start
    week_idx = 0
    while d <= end:
        week = []
        week_dates = []
        for _ in range(7):
            if d <= end:
                week_dates.append(d)
                iso = d.isoformat()
                jwords = entries.get(d, {}).get("words", 0)
                owords = other_words.get(d, 0)
                words = jwords + owords
                level = (
                    0 if words == 0 else
                    1 if words < 100 else
                    2 if words < 400 else
                    3 if words < 1000 else 4
                )
                wd_str = WEEKDAYS_ZH[d.weekday()]
                if words:
                    parts = []
                    if jwords:
                        parts.append(f"日记 {jwords:,} 字")
                    if owords:
                        parts.append(f"随笔 {owords:,} 字")
                    tip = f"{iso} {wd_str} · 共 {words:,} 字（{' + '.join(parts)}）"
                else:
                    tip = f"{iso} {wd_str} · 未写作"
                has_doc = iso in day_docs
                is_today = (d == end)
                classes = ["cell", f"lv{level}"]
                if has_doc:
                    classes.append("clickable")
                if is_today:
                    classes.append("is-today")
                data = f' data-date="{iso}"' if has_doc else ""
                week.append(f'<div class="{" ".join(classes)}"{data} data-tip="{esc(tip)}"></div>')
            else:
                week.append('<div class="cell empty"></div>')
            d += timedelta(days=1)
        label = next((f"{wd.month}月" for wd in week_dates if wd.day == 1), "")
        months.append(f'<div class="month-slot" data-w="{week_idx}">{label}</div>')
        weeks.append(f'<div class="week" data-w="{week_idx}">' + "".join(week) + "</div>")
        week_idx += 1
    return "".join(weeks), "".join(months), week_idx


def esc(s):
    return html.escape(str(s))


# 精致统一的 1.5px 线性 SVG 图标库（完全离线，不依赖外部图标字体）
ICONS = {
    "search": '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    "sun": '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    "moon": '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    "github": '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>',
    "book": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>',
    "calendar": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    "flame": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>',
    "mountain": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 3 4 8 5-5 5 15H2L8 3z"/></svg>',
    "feather": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>',
    "compass": '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    "arrow_right": '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    "close": '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
}


JS = r"""
const DATA = __DATA__;
const SUN_ICON = '__SUN_ICON__';
const MOON_ICON = '__MOON_ICON__';

// ── 三语切换（默认跟随系统语言，支持中文 / English / 日本語）────────
function detectSystemLang() {
  const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"]);
  for (const item of list) {
    const l = String(item || "").toLowerCase();
    if (l.startsWith("zh")) return "zh";
    if (l.startsWith("ja")) return "ja";
    if (l.startsWith("en")) return "en";
  }
  return "en";
}
const LANG_NATIVE = { zh: "中文", en: "English", ja: "日本語" };
const I18N = {
  zh: {
    brandSub: "人生档案与自省书房",
    searchBtn: "搜索",
    themeLight: "浅色",
    themeDark: "深色",
    themeToLight: "切换到浅色主题",
    themeToDark: "切换到深色主题",
    navOverview: "概览",
    navHeat: "写作脉络",
    navJournal: "日记",
    navValues: "价值观",
    navWork: "职业与科研",
    navThoughts: "思考随笔",
    navDecisions: "决策日志",
    navMilestones: "人生里程碑",
    kpiDays: "累计日记天数",
    kpiRecent: "近一年写作天数",
    kpiStreak: "当前连续天数",
    kpiLongest: "最长连续天数",
    kpiWords: "累计记录字数",
    unitDay: "天",
    kpiRecentSub: "滚动 365 天活跃",
    kpiLongestSub: "历史最佳纪录",
    heatTitle: "写作脉络",
    heatSub: "有记录的格子均可点击直达当日内容",
    hmYear: "近一年",
    hmHalf: "近半年",
    weekdays: ["一", "", "三", "", "五", "", ""],
    legendLess: "少",
    legendMore: "多",
    valuesCompass: "个人坐标系",
    thoughtFilterPh: "筛选标题或摘要…",
    sortDesc: "最新",
    sortAsc: "最早",
    sortWords: "字数",
    thoughtEmpty: "没有匹配的思考随笔",
    footerLocal: "纯本地生成，无外网请求，个人数据不离开本机。",
    searchPh: "搜索所有日记、思考随笔、决策与原则…",
    searchMove: "↑↓ 选择",
    searchOpen: "Enter 打开",
    searchClose: "Esc 关闭",
    sysOpt: (n) => `自动 (${n})`,
  },
  en: {
    brandSub: "Personal Archive & Reflection Study",
    searchBtn: "Search",
    themeLight: "Light",
    themeDark: "Dark",
    themeToLight: "Switch to light theme",
    themeToDark: "Switch to dark theme",
    navOverview: "Overview",
    navHeat: "Writing Pulse",
    navJournal: "Journal",
    navValues: "Values",
    navWork: "Career & Research",
    navThoughts: "Essays",
    navDecisions: "Decisions",
    navMilestones: "Milestones",
    kpiDays: "Total Journal Days",
    kpiRecent: "Active Days (1Y)",
    kpiStreak: "Current Streak",
    kpiLongest: "Longest Streak",
    kpiWords: "Total Words Logged",
    unitDay: "d",
    kpiRecentSub: "Rolling 365-day activity",
    kpiLongestSub: "All-time best record",
    heatTitle: "Writing Pulse",
    heatSub: "Click any active cell to open that day's entry",
    hmYear: "Past Year",
    hmHalf: "Past 6M",
    weekdays: ["Mon", "", "Wed", "", "Fri", "", ""],
    legendLess: "Less",
    legendMore: "More",
    valuesCompass: "Personal Compass",
    thoughtFilterPh: "Filter title or excerpt…",
    sortDesc: "Newest",
    sortAsc: "Oldest",
    sortWords: "Words",
    thoughtEmpty: "No matching essays",
    footerLocal: "Generated 100% locally with zero network requests. Your data never leaves this device.",
    searchPh: "Search journals, essays, decisions, and values…",
    searchMove: "↑↓ Select",
    searchOpen: "Enter Open",
    searchClose: "Esc Close",
    sysOpt: (n) => `Auto (${n})`,
  },
  ja: {
    brandSub: "人生アーカイブ & 内省書斎",
    searchBtn: "検索",
    themeLight: "ライト",
    themeDark: "ダーク",
    themeToLight: "ライトテーマに切替",
    themeToDark: "ダークテーマに切替",
    navOverview: "概要",
    navHeat: "執筆パルス",
    navJournal: "日記",
    navValues: "価値観",
    navWork: "キャリア・研究",
    navThoughts: "思考エッセイ",
    navDecisions: "意思決定",
    navMilestones: "マイルストーン",
    kpiDays: "累計日記日数",
    kpiRecent: "直近1年の執筆日",
    kpiStreak: "現在の連続日数",
    kpiLongest: "最長連続日数",
    kpiWords: "累計記録文字数",
    unitDay: "日",
    kpiRecentSub: "過去365日の記録",
    kpiLongestSub: "自己ベスト記録",
    heatTitle: "執筆パルス",
    heatSub: "記録のあるマスをクリックして当日の記事を開く",
    hmYear: "過去1年",
    hmHalf: "過去6ヶ月",
    weekdays: ["月", "", "水", "", "金", "", ""],
    legendLess: "少",
    legendMore: "多",
    valuesCompass: "個人の羅針盤",
    thoughtFilterPh: "タイトルや抜粋で絞り込み…",
    sortDesc: "新着順",
    sortAsc: "古い順",
    sortWords: "文字数順",
    thoughtEmpty: "一致するエッセイがありません",
    footerLocal: "完全ローカル生成・外部通信なし。個人データは端末外に送信されません。",
    searchPh: "日記・エッセイ・意思決定・価値観を全文検索…",
    searchMove: "↑↓ 選択",
    searchOpen: "Enter 開く",
    searchClose: "Esc 閉じる",
    sysOpt: (n) => `自動 (${n})`,
  },
};

function getInitialLangPref() {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "zh" || q === "en" || q === "ja" || q === "auto") return q;
  } catch (_) {}
  const saved = localStorage.getItem("myLifeLang");
  if (saved === "zh" || saved === "en" || saved === "ja" || saved === "auto") return saved;
  return "auto";
}

let currentLangPref = getInitialLangPref();
let currentLang = currentLangPref === "auto" ? detectSystemLang() : currentLangPref;
const langSelect = document.getElementById("lang-select");

function applyLang(pref) {
  currentLangPref = (pref === "zh" || pref === "en" || pref === "ja") ? pref : "auto";
  localStorage.setItem("myLifeLang", currentLangPref);
  const sys = detectSystemLang();
  currentLang = currentLangPref === "auto" ? sys : currentLangPref;
  const dict = I18N[currentLang] || I18N.en;
  document.documentElement.lang = currentLang === "zh" ? "zh-CN" : currentLang;
  if (langSelect) {
    langSelect.value = currentLangPref;
    const autoOpt = langSelect.querySelector('option[value="auto"]');
    if (autoOpt) autoOpt.textContent = dict.sysOpt(LANG_NATIVE[sys] || "English");
  }
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key && typeof dict[key] === "string") el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    const key = el.getAttribute("data-i18n-ph");
    if (key && typeof dict[key] === "string") el.setAttribute("placeholder", dict[key]);
  });
  const wdSpans = document.querySelectorAll(".hm-weekdays span");
  if (wdSpans.length === 7 && Array.isArray(dict.weekdays)) {
    wdSpans.forEach((sp, i) => { sp.textContent = dict.weekdays[i] || ""; });
  }
  applyTheme(document.documentElement.dataset.theme || "light");
}

// ── 主题切换 ───────────────────────────────────────────────────────
const themeBtn = document.getElementById("theme-toggle");
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem("myLifeTheme", t);
  const dict = I18N[currentLang] || I18N.zh;
  themeBtn.innerHTML = (t === "dark" ? SUN_ICON + `<span>${dict.themeLight}</span>` : MOON_ICON + `<span>${dict.themeDark}</span>`);
  themeBtn.setAttribute("aria-label", t === "dark" ? dict.themeToLight : dict.themeToDark);
}
themeBtn.addEventListener("click", () =>
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
if (langSelect) {
  langSelect.addEventListener("change", () => applyLang(langSelect.value));
}
applyLang(currentLangPref);

// ── 文档索引 ───────────────────────────────────────────────────────
const docMap = new Map(DATA.all.map(d => [d.path, d]));
const categoryLists = new Map();
for (const doc of DATA.all) {
  if (!categoryLists.has(doc.category)) categoryLists.set(doc.category, []);
  categoryLists.get(doc.category).push(doc);
}

function escHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
const escAttr = s => escHtml(s).replace(/"/g, "&quot;");

// GitHub 风格中文/英文标题锚点，用于支持仓内 #anchor 跳转
function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^\u4e00-\u9fffa-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function renderLink(label, target, sourcePath, original) {
  try {
    const base = new URL(sourcePath, "https://my-life.local/");
    const url = new URL(target, base);
    if (url.origin === base.origin && !/^[a-z][a-z\d+.-]*:/i.test(target)) {
      const path = decodeURIComponent(url.pathname.slice(1));
      const hash = url.hash ? decodeURIComponent(url.hash.slice(1)) : "";
      if (docMap.has(path)) {
        const hashAttr = hash ? ` data-doc-hash="${escAttr(hash)}"` : "";
        return `<a href="#doc=${encodeURIComponent(path)}" data-doc-path="${escAttr(path)}"${hashAttr}>${escHtml(label)}</a>`;
      }
    } else if (/^https?:$/.test(url.protocol)) {
      return `<a href="${escAttr(url.href)}" target="_blank" rel="noopener noreferrer">${escHtml(label)}</a>`;
    }
  } catch (_) { /* 无效链接保留原文 */ }
  return escHtml(original);
}

// LaTeX → Unicode：离线友好，覆盖常见数学符号
function texToUnicode(tex) {
  const sym = {
    "\\alpha":"α","\\beta":"β","\\gamma":"γ","\\delta":"δ","\\epsilon":"ε","\\varepsilon":"ε",
    "\\zeta":"ζ","\\eta":"η","\\theta":"θ","\\lambda":"λ","\\mu":"μ","\\nu":"ν","\\xi":"ξ",
    "\\pi":"π","\\rho":"ρ","\\sigma":"σ","\\tau":"τ","\\phi":"φ","\\varphi":"φ","\\chi":"χ",
    "\\psi":"ψ","\\omega":"ω","\\Gamma":"Γ","\\Delta":"Δ","\\Theta":"Θ","\\Lambda":"Λ",
    "\\Sigma":"Σ","\\Phi":"Φ","\\Psi":"Ψ","\\Omega":"Ω",
    "\\cdot":"·","\\times":"×","\\div":"÷","\\pm":"±","\\leq":"≤","\\geq":"≥","\\neq":"≠",
    "\\approx":"≈","\\propto":"∝","\\infty":"∞","\\partial":"∂","\\nabla":"∇",
    "\\sum":"∑","\\prod":"∏","\\int":"∫","\\sqrt":"√","\\in":"∈","\\notin":"∉",
    "\\subset":"⊂","\\supset":"⊃","\\cup":"∪","\\cap":"∩","\\forall":"∀","\\exists":"∃",
    "\\rightarrow":"→","\\leftarrow":"←","\\Rightarrow":"⇒","\\Leftarrow":"⇐","\\mapsto":"↦",
    "\\ldots":"…","\\dots":"…","\\max":"max","\\min":"min","\\arg":"arg","\\log":"log",
    "\\ln":"ln","\\exp":"exp","\\sin":"sin","\\cos":"cos","\\tan":"tan"
  };
  let s = tex;
  for (const k of Object.keys(sym)) s = s.split(k).join(sym[k]);
  s = s.replace(/\\(quad|qquad|;|,|!|\s)/g, " ").replace(/\\text\{([^}]*)\}/g, "$1");
  const sub = {"0":"₀","1":"₁","2":"₂","3":"₃","4":"₄","5":"₅","6":"₆","7":"₇","8":"₈","9":"₉",
               "a":"ₐ","e":"ₑ","i":"ᵢ","j":"ⱼ","k":"ₖ","n":"ₙ","o":"ₒ","r":"ᵣ","s":"ₛ","t":"ₜ","u":"ᵤ","x":"ₓ"};
  const sup = {"0":"⁰","1":"¹","2":"²","3":"³","4":"⁴","5":"⁵","6":"⁶","7":"⁷","8":"⁸","9":"⁹",
               "a":"ᵃ","b":"ᵇ","c":"ᶜ","d":"ᵈ","e":"ᵉ","i":"ⁱ","n":"ⁿ","o":"ᵒ","r":"ʳ","s":"ˢ","t":"ᵗ","+":"⁺","-":"⁻","*":"ˣ"};
  s = s.replace(/_\{?([0-9aeijknorstux])\}?/g, (m, c) => sub[c] || m);
  s = s.replace(/\^\{?([0-9abcdeinorst+\-*])\}?/g, (m, c) => sup[c] || m);
  s = s.replace(/[{}]/g, "");
  return s;
}

const STATUS_BADGE_MAP = {
  "已采纳": "pill-done",
  "待定": "pill-pending",
  "未采纳": "pill-closed",
  "已失效": "pill-muted",
};

// 增强版离线 Markdown 渲染器：支持 thead/tbody、ul/ol 嵌套、连续引用块、标题锚点、数学公式与台账徽章
function renderMd(src, sourcePath = "", stripFirstH1 = true) {
  const lines = src.split("\n");
  const out = [];
  let inCode = false, inMath = false, mathBuf = [];
  let para = [], quoteBuf = [], tableRows = [];
  let listStack = []; // [{ tag: 'ul'|'ol', indent: number }]
  let skippedH1 = false;

  const inline = (t) => {
    const tokens = [];
    const protectedText = t.replace(/`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g,
      (match, code, label, target) => {
        let rendered;
        if (code !== undefined) {
          if (docMap.has(code)) {
            rendered = `<a class="code-link" href="#doc=${encodeURIComponent(code)}" data-doc-path="${escAttr(code)}"><code>${escHtml(code)}</code></a>`;
          } else {
            rendered = `<code>${escHtml(code)}</code>`;
          }
        } else {
          rendered = renderLink(label, target, sourcePath, match);
        }
        return `\u0000${tokens.push(rendered) - 1}\u0000`;
      });
    return escHtml(protectedText)
      .replace(/\$([^$\n]+)\$/g, (m, c) => /[\\^_]/.test(c) ? '<span class="math">' + texToUnicode(c) + "</span>" : m)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
      .replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)]);
  };

  const flushPara = () => {
    if (para.length) {
      out.push("<p>" + para.map(inline).join("<br>") + "</p>");
      para = [];
    }
  };
  const flushQuote = () => {
    if (quoteBuf.length) {
      const inner = quoteBuf
        .join("\n")
        .split(/\n{2,}/)
        .map(block => "<p>" + block.split("\n").map(inline).join("<br>") + "</p>")
        .join("");
      out.push("<blockquote>" + inner + "</blockquote>");
      quoteBuf = [];
    }
  };
  const closeLists = (minIndent = -1) => {
    while (listStack.length && listStack[listStack.length - 1].indent > minIndent) {
      out.push(`</${listStack.pop().tag}>`);
    }
  };
  const flushTable = () => {
    if (!tableRows.length) return;
    const header = tableRows[0];
    const body = tableRows.slice(1);
    const isLedger = sourcePath.includes("AI建议台账");
    let htmlStr = '<div class="table-wrap"><table><thead><tr>' +
      header.map(c => "<th>" + inline(c) + "</th>").join("") +
      "</tr></thead><tbody>";
    for (const row of body) {
      htmlStr += "<tr>" + row.map((c, idx) => {
        if (isLedger && idx === 3 && STATUS_BADGE_MAP[c]) {
          return `<td><span class="pill ${STATUS_BADGE_MAP[c]}">${escHtml(c)}</span></td>`;
        }
        if (/^\d{4}[-.]\d{2}([-.–—~]\d{2,4}(\.\d{2})?)?$/.test(c)) {
          return `<td class="col-date">${escHtml(c)}</td>`;
        }
        return "<td>" + inline(c) + "</td>";
      }).join("") + "</tr>";
    }
    htmlStr += "</tbody></table></div>";
    out.push(htmlStr);
    tableRows = [];
  };
  const flushAllBlocks = () => { flushPara(); flushQuote(); closeLists(); flushTable(); };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    const trimmed = line.trim();

    if (/^```/.test(trimmed)) {
      if (inCode) { out.push("</code></pre>"); inCode = false; }
      else { flushAllBlocks(); out.push("<pre><code>"); inCode = true; }
      continue;
    }
    if (inCode) { out.push(escHtml(raw) + "\n"); continue; }

    // 数学块 $$ ... $$
    if (/^\$\$/.test(trimmed)) {
      if (inMath) {
        out.push('<div class="math">' + texToUnicode(escHtml(mathBuf.join(" "))) + "</div>");
        inMath = false; mathBuf = [];
      } else {
        flushAllBlocks();
        const rest = trimmed.slice(2).replace(/\$\$\s*$/, "");
        if (rest && /\$\$\s*$/.test(trimmed) && trimmed.length > 4) {
          out.push('<div class="math">' + texToUnicode(escHtml(rest)) + "</div>");
        } else { inMath = true; mathBuf = rest ? [rest] : []; }
      }
      continue;
    }
    if (inMath) { mathBuf.push(trimmed); continue; }

    // 表格
    if (/^\|.*\|$/.test(trimmed)) {
      flushPara(); flushQuote(); closeLists();
      const cells = trimmed.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
      tableRows.push(cells);
      continue;
    } else {
      flushTable();
    }

    // 引用块（连续多行合并）
    let m;
    if ((m = line.match(/^>\s?(.*)/))) {
      flushPara(); closeLists();
      quoteBuf.push(m[1]);
      continue;
    } else {
      flushQuote();
    }

    if (!trimmed) {
      flushPara();
      closeLists();
      continue;
    }

    // 标题
    if ((m = line.match(/^(#{1,4})\s+(.*)/))) {
      flushPara(); closeLists();
      const level = m[1].length;
      if (stripFirstH1 && level === 1 && !skippedH1) {
        skippedH1 = true;
        continue;
      }
      const tagLevel = Math.min(level + 1, 5);
      const slug = slugifyHeading(m[2]);
      out.push(`<h${tagLevel} id="${escAttr(slug)}">${inline(m[2])}</h${tagLevel}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushPara(); closeLists();
      out.push("<hr>");
      continue;
    }

    // 任务列表 / 无序列表 / 有序列表（支持缩进层级）
    const taskM = line.match(/^(\s*)[-*]\s+\[([ xX])\]\s+(.*)/);
    const ulM = !taskM && line.match(/^(\s*)[-*]\s+(.*)/);
    const olM = !taskM && !ulM && line.match(/^(\s*)\d+\.\s+(.*)/);
    if (taskM || ulM || olM) {
      flushPara();
      const indent = (taskM || ulM || olM)[1].replace(/\t/g, "  ").length;
      const tag = olM ? "ol" : "ul";
      const content = taskM ? taskM[3] : (ulM ? ulM[2] : olM[2]);
      while (listStack.length && listStack[listStack.length - 1].indent > indent) {
        out.push(`</${listStack.pop().tag}>`);
      }
      if (!listStack.length || listStack[listStack.length - 1].indent < indent) {
        out.push(`<${tag}>`);
        listStack.push({ tag, indent });
      } else if (listStack[listStack.length - 1].tag !== tag) {
        out.push(`</${listStack.pop().tag}><${tag}>`);
        listStack.push({ tag, indent });
      }
      if (taskM) {
        const checked = taskM[2].toLowerCase() === "x" ? " checked" : "";
        out.push(`<li class="task"><label><input type="checkbox" disabled${checked}><span>${inline(content)}</span></label></li>`);
      } else {
        out.push(`<li>${inline(content)}</li>`);
      }
      continue;
    }

    closeLists();
    para.push(line);
  }

  flushAllBlocks();
  return out.join("\n");
}

// ── 阅读器弹窗 ─────────────────────────────────────────────────────
const overlay = document.getElementById("overlay");
const modalCat = document.getElementById("modal-cat");
const modalTitle = document.getElementById("modal-title");
const modalMeta = document.getElementById("modal-meta");
const modalSameDay = document.getElementById("modal-sameday");
const modalBody = document.getElementById("modal-body");
const modalProgress = document.getElementById("modal-progress-bar");
const modalNav = document.getElementById("modal-nav");
let currentDoc = null;
let currentSameDayPaths = [];

// 阅读字号控制
const FONT_SIZES = [14.5, 15.8, 17.2];
let fontIdx = Number(localStorage.getItem("myLifeFontIdx") ?? 1);
if (!Number.isInteger(fontIdx) || fontIdx < 0 || fontIdx >= FONT_SIZES.length) fontIdx = 1;
function applyFontIdx() {
  modalBody.style.fontSize = FONT_SIZES[fontIdx] + "px";
  localStorage.setItem("myLifeFontIdx", String(fontIdx));
  document.getElementById("font-dec").disabled = fontIdx === 0;
  document.getElementById("font-inc").disabled = fontIdx === FONT_SIZES.length - 1;
}
document.getElementById("font-dec").addEventListener("click", () => { if (fontIdx > 0) { fontIdx--; applyFontIdx(); } });
document.getElementById("font-inc").addEventListener("click", () => { if (fontIdx < FONT_SIZES.length - 1) { fontIdx++; applyFontIdx(); } });
applyFontIdx();

function openDoc(path, opts = {}) {
  const doc = docMap.get(path);
  if (!doc) return;
  currentDoc = doc;
  currentSameDayPaths = opts.sameDayPaths || [];

  modalCat.textContent = doc.category;
  modalTitle.textContent = doc.title;
  const metaBits = [
    doc.date || "",
    `${doc.words.toLocaleString()} 字`,
    `约 ${doc.read_min} 分钟阅读`,
    doc.path,
  ].filter(Boolean);
  modalMeta.innerHTML = metaBits.map(b => `<span>${escHtml(b)}</span>`).join('<span class="dot">·</span>');

  if (currentSameDayPaths.length > 1) {
    modalSameDay.innerHTML = '<span class="sameday-label">同日记录</span>' +
      currentSameDayPaths.map(p => {
        const d = docMap.get(p);
        if (!d) return "";
        const active = p === doc.path ? " active" : "";
        return `<button class="sameday-chip${active}" data-open-path="${escAttr(p)}">${escHtml(d.category)} · ${escHtml(d.title)}</button>`;
      }).join("");
    modalSameDay.hidden = false;
  } else {
    modalSameDay.hidden = true;
    modalSameDay.innerHTML = "";
  }

  modalBody.innerHTML = renderMd(doc.text, doc.path, true);
  modalBody.scrollTop = 0;
  modalProgress.style.transform = "scaleX(0)";

  // 同类上下篇导航
  const siblings = categoryLists.get(doc.category) || [];
  const idx = siblings.findIndex(d => d.path === doc.path);
  const prevDoc = idx > 0 ? siblings[idx - 1] : null;
  const nextDoc = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  if (siblings.length > 1) {
    modalNav.hidden = false;
    modalNav.innerHTML = `
      <button class="nav-btn prev" ${prevDoc ? `data-open-path="${escAttr(prevDoc.path)}"` : "disabled"}>
        <span class="nav-dir">← 较新一篇</span>
        <span class="nav-name">${prevDoc ? escHtml(prevDoc.title) : "已是最新"}</span>
      </button>
      <button class="nav-btn next" ${nextDoc ? `data-open-path="${escAttr(nextDoc.path)}"` : "disabled"}>
        <span class="nav-dir">较早一篇 →</span>
        <span class="nav-name">${nextDoc ? escHtml(nextDoc.title) : "已是开端"}</span>
      </button>
    `;
  } else {
    modalNav.hidden = true;
    modalNav.innerHTML = "";
  }

  overlay.classList.add("open");
  document.body.style.overflow = "hidden";

  if (opts.hash) {
    const targetSlug = slugifyHeading(opts.hash);
    requestAnimationFrame(() => {
      const heading = Array.from(modalBody.querySelectorAll("h2,h3,h4,h5"))
        .find(h => h.id === targetSlug || h.id === opts.hash || h.id.includes(targetSlug));
      if (heading) {
        heading.scrollIntoView({ behavior: "smooth", block: "start" });
        heading.classList.add("anchor-flash");
        setTimeout(() => heading.classList.remove("anchor-flash"), 1800);
      }
    });
  }
}

function closeModal() {
  overlay.classList.remove("open");
  document.body.style.overflow = "";
  currentDoc = null;
}

modalBody.addEventListener("scroll", () => {
  const maxScroll = modalBody.scrollHeight - modalBody.clientHeight;
  const ratio = maxScroll > 0 ? Math.min(1, modalBody.scrollTop / maxScroll) : 0;
  modalProgress.style.transform = `scaleX(${ratio})`;
});

modalBody.addEventListener("click", (e) => {
  const link = e.target.closest("a[data-doc-path]");
  if (!link) return;
  e.preventDefault();
  openDoc(link.dataset.docPath, { hash: link.dataset.docHash || "" });
});

modalSameDay.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-open-path]");
  if (btn) openDoc(btn.dataset.openPath, { sameDayPaths: currentSameDayPaths });
});

modalNav.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-open-path]");
  if (btn && !btn.disabled) openDoc(btn.dataset.openPath);
});

overlay.addEventListener("click", (e) => { if (e.target === overlay) closeModal(); });
document.getElementById("modal-close").addEventListener("click", closeModal);

// 全局点击绑定（任何带 data-open-doc 的条目）
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-open-doc]");
  if (el) openDoc(el.dataset.openDoc);
});

// 热力图点击与防溢出悬浮提示
const tooltip = document.getElementById("tooltip");
document.querySelectorAll(".cell[data-tip]").forEach((el) => {
  el.addEventListener("mouseenter", () => {
    tooltip.textContent = el.dataset.tip;
    tooltip.style.display = "block";
  });
  el.addEventListener("mousemove", (e) => {
    const pad = 12;
    const rect = tooltip.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX, rect.width / 2 + pad), window.innerWidth - rect.width / 2 - pad);
    const y = Math.max(e.clientY - 12, rect.height + pad);
    tooltip.style.left = x + "px";
    tooltip.style.top = y + "px";
  });
  el.addEventListener("mouseleave", () => { tooltip.style.display = "none"; });
});

document.querySelectorAll(".cell.clickable[data-date]").forEach((el) => {
  el.addEventListener("click", () => {
    const paths = DATA.dayDocs[el.dataset.date];
    if (paths && paths.length) {
      openDoc(paths[0], { sameDayPaths: paths });
    }
  });
});

// ── 热力图视图切换（近一年 / 近半年）──────────────────────────────
const heatmapWrap = document.getElementById("heatmap-scroll");
const totalWeeks = Number(heatmapWrap?.dataset.weeks || 53);
function applyHeatmapRange(range) {
  localStorage.setItem("myLifeHeatmapRange", range);
  document.querySelectorAll("[data-hm-range]").forEach(b =>
    b.classList.toggle("active", b.dataset.hmRange === range));
  if (heatmapWrap) heatmapWrap.classList.toggle("is-half", range === "half");
  const cutoff = range === "half" ? Math.max(0, totalWeeks - 26) : 0;
  document.querySelectorAll(".week[data-w], .month-slot[data-w]").forEach(el => {
    el.classList.toggle("hidden-w", Number(el.dataset.w) < cutoff);
  });
  if (heatmapWrap) {
    requestAnimationFrame(() => { heatmapWrap.scrollLeft = heatmapWrap.scrollWidth; });
  }
}
document.querySelectorAll("[data-hm-range]").forEach(btn =>
  btn.addEventListener("click", () => applyHeatmapRange(btn.dataset.hmRange)));
applyHeatmapRange(localStorage.getItem("myLifeHeatmapRange") || "year");

// ── 日记展开 / 收起 ────────────────────────────────────────────────
const journalToggle = document.getElementById("journal-expand");
if (journalToggle) {
  let expanded = false;
  journalToggle.addEventListener("click", () => {
    expanded = !expanded;
    document.querySelectorAll(".journal-item.is-extra").forEach(el => {
      el.hidden = !expanded;
    });
    journalToggle.textContent = expanded ? "收起至最近 6 篇" : `展开全部 ${journalToggle.dataset.total} 篇`;
  });
}

// ── 思考随笔：实时筛选 + 排序切换 ─────────────────────────────────
const thoughtsGrid = document.getElementById("thoughts-grid");
const thoughtFilter = document.getElementById("thought-filter");
const thoughtEmpty = document.getElementById("thought-empty");
let currentThoughtSort = localStorage.getItem("myLifeThoughtSort") || "desc";

function updateThoughtsView() {
  if (!thoughtsGrid) return;
  const q = (thoughtFilter?.value || "").trim().toLowerCase();
  const cards = Array.from(thoughtsGrid.querySelectorAll(".thought-card"));
  cards.sort((a, b) => {
    if (currentThoughtSort === "words") return Number(b.dataset.words) - Number(a.dataset.words);
    if (currentThoughtSort === "asc") return Number(a.dataset.ts) - Number(b.dataset.ts);
    return Number(b.dataset.ts) - Number(a.dataset.ts);
  });
  let visible = 0;
  for (const card of cards) {
    thoughtsGrid.appendChild(card);
    const hay = card.dataset.search || "";
    const match = !q || hay.includes(q);
    card.hidden = !match;
    if (match) visible++;
  }
  if (thoughtEmpty) thoughtEmpty.hidden = visible > 0;
  document.querySelectorAll("[data-thought-sort]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.thoughtSort === currentThoughtSort));
}
document.querySelectorAll("[data-thought-sort]").forEach(btn => {
  btn.addEventListener("click", () => {
    currentThoughtSort = btn.dataset.thoughtSort;
    localStorage.setItem("myLifeThoughtSort", currentThoughtSort);
    updateThoughtsView();
  });
});
if (thoughtFilter) thoughtFilter.addEventListener("input", updateThoughtsView);
updateThoughtsView();

// ── 全局命令搜索（⌘K / /）─────────────────────────────────────────
const searchOverlay = document.getElementById("search-overlay");
const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
let searchMatches = [];
let searchIdx = 0;

function openSearch() {
  searchOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
  searchInput.value = "";
  renderSearchResults("");
  requestAnimationFrame(() => searchInput.focus());
}
function closeSearch() {
  searchOverlay.classList.remove("open");
  if (!overlay.classList.contains("open")) document.body.style.overflow = "";
}

function highlightText(raw, query) {
  if (!query) return escHtml(raw);
  const lower = raw.toLowerCase();
  const pos = lower.indexOf(query);
  if (pos === -1) return escHtml(raw);
  return escHtml(raw.slice(0, pos)) + "<mark>" + escHtml(raw.slice(pos, pos + query.length)) + "</mark>" + escHtml(raw.slice(pos + query.length));
}

function highlightSnippet(doc, query) {
  const cleanBody = doc.text.replace(/^#+\s+/gm, "").replace(/[#>*`\[\]|]/g, " ").replace(/\s+/g, " ").trim();
  if (!query) {
    const base = doc.excerpt || cleanBody;
    return escHtml(base.slice(0, 92)) + (base.length > 92 ? "…" : "");
  }
  const lower = cleanBody.toLowerCase();
  const pos = lower.indexOf(query);
  if (pos === -1) {
    const base = doc.excerpt || cleanBody;
    return escHtml(base.slice(0, 92)) + (base.length > 92 ? "…" : "");
  }
  const start = Math.max(0, pos - 28);
  const end = Math.min(cleanBody.length, pos + query.length + 66);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < cleanBody.length ? "…" : "";
  const before = escHtml(cleanBody.slice(start, pos));
  const hit = escHtml(cleanBody.slice(pos, pos + query.length));
  const after = escHtml(cleanBody.slice(pos + query.length, end));
  return `${prefix}${before}<mark>${hit}</mark>${after}${suffix}`;
}

function renderSearchResults(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    searchMatches = DATA.all.slice(0, 10);
  } else {
    const scored = [];
    for (const d of DATA.all) {
      const titleHit = d.title.toLowerCase().includes(q);
      const bodyHit = d.text.toLowerCase().includes(q);
      if (titleHit || bodyHit) {
        scored.push({ doc: d, score: (titleHit ? 2 : 0) + (bodyHit ? 1 : 0) });
      }
    }
    scored.sort((a, b) => b.score - a.score || b.doc.ts - a.doc.ts);
    searchMatches = scored.slice(0, 20).map(x => x.doc);
  }
  searchIdx = 0;
  if (!searchMatches.length) {
    searchResults.innerHTML = '<div class="search-empty">没有找到包含该关键词的记录</div>';
    return;
  }
  searchResults.innerHTML = searchMatches.map((d, i) => `
    <button class="search-item${i === 0 ? " active" : ""}" data-sidx="${i}">
      <div class="search-item-head">
        <span class="search-cat">${escHtml(d.category)}</span>
        <span class="search-title">${highlightText(d.title, q)}</span>
        <span class="search-date">${escHtml(d.date || "")}</span>
      </div>
      <div class="search-snippet">${highlightSnippet(d, q)}</div>
    </button>
  `).join("");
}

function moveSearchSelection(delta) {
  if (!searchMatches.length) return;
  searchIdx = (searchIdx + delta + searchMatches.length) % searchMatches.length;
  searchResults.querySelectorAll(".search-item").forEach((el, i) => {
    const isAct = i === searchIdx;
    el.classList.toggle("active", isAct);
    if (isAct) el.scrollIntoView({ block: "nearest" });
  });
}

document.getElementById("search-trigger").addEventListener("click", openSearch);
searchOverlay.addEventListener("click", (e) => { if (e.target === searchOverlay) closeSearch(); });
searchInput.addEventListener("input", () => renderSearchResults(searchInput.value));
searchResults.addEventListener("click", (e) => {
  const item = e.target.closest(".search-item");
  if (!item) return;
  const doc = searchMatches[Number(item.dataset.sidx)];
  if (doc) { closeSearch(); openDoc(doc.path); }
});

document.addEventListener("keydown", (e) => {
  const isInput = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if (searchOverlay.classList.contains("open")) closeSearch();
    else { if (overlay.classList.contains("open")) closeModal(); openSearch(); }
    return;
  }
  if (e.key === "/" && !isInput && !overlay.classList.contains("open") && !searchOverlay.classList.contains("open")) {
    e.preventDefault();
    openSearch();
    return;
  }
  if (searchOverlay.classList.contains("open")) {
    if (e.key === "Escape") { closeSearch(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); moveSearchSelection(1); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); moveSearchSelection(-1); return; }
    if (e.key === "Enter" && searchMatches[searchIdx]) {
      e.preventDefault();
      const doc = searchMatches[searchIdx];
      closeSearch();
      openDoc(doc.path);
    }
    return;
  }
  if (overlay.classList.contains("open")) {
    if (e.key === "Escape") { closeModal(); return; }
    if (e.key === "ArrowLeft") {
      const btn = modalNav.querySelector(".nav-btn.prev:not([disabled])");
      if (btn) openDoc(btn.dataset.openPath);
    } else if (e.key === "ArrowRight") {
      const btn = modalNav.querySelector(".nav-btn.next:not([disabled])");
      if (btn) openDoc(btn.dataset.openPath);
    }
  }
});

// ── 吸顶模块导航滚动高亮 ──────────────────────────────────────────
const navLinks = Array.from(document.querySelectorAll(".section-nav a"));
const navTargets = navLinks
  .map(a => ({ a, id: a.getAttribute("href").slice(1), el: document.getElementById(a.getAttribute("href").slice(1)) }))
  .filter(x => x.el);

function syncActiveNav() {
  if (window.scrollY < 100) {
    navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#top"));
    return;
  }
  let current = navTargets[0]?.id;
  for (const item of navTargets) {
    if (item.id === "top") continue;
    const top = item.el.getBoundingClientRect().top;
    if (top <= 110) current = item.id;
  }
  navLinks.forEach(a => a.classList.toggle("active", a.getAttribute("href") === "#" + current));
}
navLinks.forEach(a => a.addEventListener("click", () => {
  navLinks.forEach(x => x.classList.toggle("active", x === a));
}));
window.addEventListener("scroll", syncActiveNav, { passive: true });
"""


def fmt_date(ts: float) -> str:
    return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M") if ts else ""


def fmt_short_date(ts: float) -> str:
    return datetime.fromtimestamp(ts).strftime("%Y-%m-%d") if ts else ""


def main():
    entries = collect_journal()
    milestones = collect_milestones()
    thoughts = collect_thoughts()
    decisions = collect_decisions()
    values_docs = collect_docs("values", (), False)
    work_docs = collect_docs("work", (), True)

    journal_words = sum(v["words"] for v in entries.values())
    thoughts_words = sum(t["words"] for t in thoughts)
    total_words = journal_words + thoughts_words

    # 写作统计口径（与仓库历史版本完全一致）：
    # 日记按日记日期，思考随笔按最后提交日期（git 时间，见 file_ts）。
    # values/、decisions/ 与 work/ 不计入写作天数与字数。
    other_words = {}
    day_docs = {}
    for d in sorted(entries, reverse=True):
        day_docs.setdefault(d.isoformat(), []).append(entries[d]["path"])
    for item in sorted(thoughts, key=lambda t: t["ts"], reverse=True):
        day = datetime.fromtimestamp(item["ts"]).date()
        other_words[day] = other_words.get(day, 0) + item["words"]
        day_docs.setdefault(day.isoformat(), []).append(item["path"])

    heatmap, months, total_weeks = heatmap_html(entries, other_words, day_docs)

    writing_days = set(entries) | set(other_words)
    cur_streak, longest, today_done = streak_info(writing_days)
    year_ago = date.today() - timedelta(days=364)
    recent_writing_days = sum(1 for d in writing_days if d >= year_ago)
    avg_words_per_active = round(total_words / len(writing_days)) if writing_days else 0
    first_journal_date = min(entries).isoformat() if entries else "尚未开始"

    # 统一文档列表（用于阅读器、站内链接跳转、全局搜索与同类翻页）
    sorted_journal = sorted(entries.items(), reverse=True)
    sorted_thoughts = sorted(thoughts, key=lambda t: t["ts"], reverse=True)
    all_docs = []
    for d, v in sorted_journal:
        all_docs.append({
            "category": "日记",
            "title": v["title"],
            "path": v["path"],
            "date": v["date"],
            "words": v["words"],
            "read_min": v["read_min"],
            "excerpt": v["excerpt"],
            "ts": v["ts"],
            "text": v["text"],
        })
    for t in sorted_thoughts:
        all_docs.append({
            "category": "思考随笔",
            "title": t["title"],
            "path": t["path"],
            "date": t["date"],
            "words": t["words"],
            "read_min": t["read_min"],
            "excerpt": t["excerpt"],
            "ts": t["ts"],
            "text": t["text"],
        })
    for dec in decisions:
        all_docs.append({
            "category": "决策日志",
            "title": dec["title"],
            "path": dec["path"],
            "date": dec["date"],
            "words": dec["words"],
            "read_min": dec["read_min"],
            "excerpt": dec["excerpt"],
            "ts": dec["ts"],
            "text": dec["text"],
        })
    for vd in values_docs:
        all_docs.append({
            "category": "价值观",
            "title": vd["title"],
            "path": vd["path"],
            "date": vd["date"],
            "words": vd["words"],
            "read_min": vd["read_min"],
            "excerpt": vd["excerpt"],
            "ts": vd["ts"],
            "text": vd["text"],
        })
    for wd in work_docs:
        all_docs.append({
            "category": "职业与科研",
            "title": wd["title"],
            "path": wd["path"],
            "date": wd["date"],
            "words": wd["words"],
            "read_min": wd["read_min"],
            "excerpt": wd["excerpt"],
            "ts": wd["ts"],
            "text": wd["text"],
        })

    data = {"all": all_docs, "dayDocs": day_docs}
    data_json = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")

    # ── 渲染各个模块 HTML ──────────────────────────────────────────
    # 1. 日记流（默认显示最近 6 篇，与右侧卡片高度平衡，可一键展开全部）
    journal_items_html = []
    for idx, (d, v) in enumerate(sorted_journal):
        extra_cls = " is-extra" if idx >= 6 else ""
        hidden_attr = " hidden" if idx >= 6 else ""
        month_lbl = f"{d.month}月"
        day_lbl = f"{d.day:02d}"
        excerpt = esc(v["excerpt"] or "点击查看当天完整记录")
        journal_items_html.append(
            f'<button class="journal-item{extra_cls}" data-open-doc="{esc(v["path"])}"{hidden_attr}>'
            f'  <div class="j-date-badge">'
            f'    <span class="j-month">{month_lbl}</span>'
            f'    <span class="j-day">{day_lbl}</span>'
            f'    <span class="j-wd">{v["weekday"]}</span>'
            f'  </div>'
            f'  <div class="j-main">'
            f'    <div class="j-head">'
            f'      <span class="j-full-date">{v["date"]}</span>'
            f'      <span class="j-words">{v["words"]:,} 字</span>'
            f'    </div>'
            f'    <p class="j-excerpt">{excerpt}</p>'
            f'  </div>'
            f'  <span class="row-arrow">{ICONS["arrow_right"]}</span>'
            f'</button>'
        )
    journal_list_html = "".join(journal_items_html) or '<div class="empty-note">还没有日记记录</div>'
    journal_expand_btn = (
        f'<button id="journal-expand" class="ghost-btn" data-total="{len(sorted_journal)}">'
        f'展开全部 {len(sorted_journal)} 篇</button>'
        if len(sorted_journal) > 6 else ""
    )

    # 2. 价值观卡（含动态提取的个人引言）
    values_quote = extract_values_quote(values_docs)
    values_quote_html = (
        f'<blockquote class="north-quote">{esc(values_quote)}</blockquote>'
        if values_quote else ""
    )
    values_list_html = "".join(
        f'<button class="index-row" data-open-doc="{esc(d["path"])}">'
        f'  <div class="index-row-main">'
        f'    <div class="index-row-title">{esc(d["title"])}</div>'
        f'    <div class="index-row-sub">{esc(d["excerpt"])}</div>'
        f'    <div class="index-row-meta">{d["date"]} · {d["words"]:,} 字 · 约 {d["read_min"]} 分钟</div>'
        f'  </div>'
        f'  <span class="row-arrow">{ICONS["arrow_right"]}</span>'
        f'</button>'
        for d in values_docs
    ) or '<div class="empty-note">暂无价值观文档</div>'

    # 3. 职业与科研卡
    work_chips = extract_work_chips(work_docs)
    work_chips_html = (
        '<div class="chip-row">' +
        "".join(f'<span class="soft-chip">{esc(c)}</span>' for c in work_chips) +
        "</div>"
        if work_chips else ""
    )
    work_list_html = "".join(
        f'<button class="index-row" data-open-doc="{esc(d["path"])}">'
        f'  <div class="index-row-main">'
        f'    <div class="index-row-title">{esc(d["title"])}</div>'
        f'    <div class="index-row-sub">{esc(d["excerpt"])}</div>'
        f'    <div class="index-row-meta">更新于 {d["mtime"]} · {d["words"]:,} 字</div>'
        f'  </div>'
        f'  <span class="row-arrow">{ICONS["arrow_right"]}</span>'
        f'</button>'
        for d in work_docs
    ) or '<div class="empty-note">暂无内容</div>'

    # 4. 思考随笔网格
    thought_cards_html = []
    for t in sorted_thoughts:
        search_key = esc(f'{t["title"]} {t["excerpt"]}'.lower())
        badge_html = f'<span class="pill pill-accent">{esc(t["badge"])}</span>' if t["badge"] else ""
        thought_cards_html.append(
            f'<button class="thought-card" data-open-doc="{esc(t["path"])}" '
            f'data-ts="{t["ts"]:.0f}" data-words="{t["words"]}" data-search="{search_key}">'
            f'  <div class="tc-top">'
            f'    <h3 class="tc-title">{esc(t["title"])}</h3>'
            f'    {badge_html}'
            f'  </div>'
            f'  <p class="tc-excerpt">{esc(t["excerpt"] or "点击阅读全文")}</p>'
            f'  <div class="tc-foot">'
            f'    <span class="mono">{t["date"]}</span>'
            f'    <span class="dot">·</span>'
            f'    <span class="mono">{t["words"]:,} 字</span>'
            f'    <span class="dot">·</span>'
            f'    <span>约 {t["read_min"]} 分钟</span>'
            f'  </div>'
            f'</button>'
        )
    thoughts_html = "".join(thought_cards_html) or '<div class="empty-note">暂无思考随笔</div>'

    # 5. 决策日志
    bf_pending_count = sum(1 for dec in decisions if dec["backfill_kind"] in ("pending", "due", "warn"))
    bf_warn_count = sum(1 for dec in decisions if dec["backfill_kind"] in ("due", "warn"))
    if bf_warn_count:
        dec_summary_badge = f'<span class="pill pill-warn">{bf_warn_count} 条待回填核对</span>'
    elif bf_pending_count:
        dec_summary_badge = f'<span class="pill pill-pending">{bf_pending_count} 条按期追踪中</span>'
    else:
        dec_summary_badge = '<span class="pill pill-done">全部已闭环</span>'

    decisions_html = "".join(
        f'<button class="decision-item" data-open-doc="{esc(dec["path"])}">'
        f'  <div class="dec-head">'
        f'    <span class="dec-title">{esc(dec["title"])}</span>'
        f'    <span class="pill pill-{dec["status_kind"]}">{esc(dec["status"])}</span>'
        f'  </div>'
        f'  <p class="dec-excerpt">{esc(dec["excerpt"])}</p>'
        f'  <div class="dec-foot">'
        f'    <span class="mono">{esc(dec["date"])}</span>'
        f'    <span class="dot">·</span>'
        f'    <span class="bf-tag bf-{dec["backfill_kind"]}">{esc(dec["backfill_label"])}</span>'
        f'  </div>'
        f'</button>'
        for dec in decisions
    ) or '<div class="empty-note">暂无决策日志</div>'

    # 6. 人生里程碑时间线
    milestone_items_html = []
    for idx, m in enumerate(reversed(milestones)):
        note = m.get("意义", "")
        note_html = f'<p class="ms-note">{esc(note)}</p>' if note else ""
        latest_cls = " is-latest" if idx == 0 else ""
        milestone_items_html.append(
            f'<li class="ms-item{latest_cls}">'
            f'  <span class="ms-node" aria-hidden="true"></span>'
            f'  <div class="ms-content">'
            f'    <div class="ms-date mono">{esc(m.get("日期", ""))}</div>'
            f'    <div class="ms-event">{esc(m.get("事件", ""))}</div>'
            f'    {note_html}'
            f'  </div>'
            f'</li>'
        )
    milestones_html = (
        '<ol class="ms-timeline">' + "".join(milestone_items_html) + "</ol>"
        if milestone_items_html else '<div class="empty-note">暂无里程碑</div>'
    )

    journal_updated = max((v["ts"] for v in entries.values()), default=0)
    thoughts_updated = max((t["ts"] for t in thoughts), default=0)
    decisions_updated = max((d["ts"] for d in decisions), default=0)
    values_updated = max((d["ts"] for d in values_docs), default=0)
    work_updated = max((d["ts"] for d in work_docs), default=0)
    milestones_updated = file_ts(ROOT / "growth/milestones.md")

    streak_sub = "今日已落笔" if today_done else ("保持节奏中" if cur_streak > 0 else "今日尚未落笔")
    gen_time = datetime.now().strftime("%Y-%m-%d %H:%M")

    page = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VICE LIFE · 个人档案与自省书房</title>
<script>
  document.documentElement.dataset.theme =
    localStorage.getItem("myLifeTheme") ||
    (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
</script>
<style>
  :root, html[data-theme="light"] {
    --bg: #F6F4EE;
    --surface: #FDFCF9;
    --surface-hover: #FFFFFF;
    --surface-2: #F0EDE5;
    --surface-3: #E7E3D9;
    --border: rgba(36, 33, 27, 0.085);
    --border-strong: rgba(36, 33, 27, 0.16);
    --ink: #1C1B18;
    --ink-2: #57534C;
    --ink-3: #8B857B;
    --accent: #2D6A54;
    --accent-hover: #215240;
    --accent-soft: rgba(45, 106, 84, 0.09);
    --accent-ring: rgba(45, 106, 84, 0.25);
    --warm: #B26735;
    --warm-soft: rgba(178, 103, 53, 0.10);
    --warn: #B84233;
    --warn-soft: rgba(184, 66, 51, 0.10);
    --c0: #EAE6DC;
    --c1: #C7DFD2;
    --c2: #86BCA2;
    --c3: #499274;
    --c4: #225B45;
    --shadow-sm: 0 1px 2px rgba(28, 27, 24, 0.04), 0 4px 12px rgba(28, 27, 24, 0.03);
    --shadow-md: 0 4px 14px rgba(28, 27, 24, 0.06), 0 12px 32px rgba(28, 27, 24, 0.05);
    --shadow-lg: 0 24px 64px rgba(20, 18, 14, 0.18), 0 4px 16px rgba(20, 18, 14, 0.08);
    --overlay: rgba(24, 22, 18, 0.44);
    --glow-1: rgba(45, 106, 84, 0.065);
    --glow-2: rgba(178, 103, 53, 0.055);
    --mark-bg: rgba(217, 155, 67, 0.28);
    --nav-bg: rgba(246, 244, 238, 0.86);
  }
  html[data-theme="dark"] {
    --bg: #111210;
    --surface: #181A17;
    --surface-hover: #1D201C;
    --surface-2: #212420;
    --surface-3: #2B2F29;
    --border: rgba(242, 238, 230, 0.08);
    --border-strong: rgba(242, 238, 230, 0.16);
    --ink: #EDE9E0;
    --ink-2: #AAA499;
    --ink-3: #757068;
    --accent: #62B694;
    --accent-hover: #7DCAA9;
    --accent-soft: rgba(98, 182, 148, 0.12);
    --accent-ring: rgba(98, 182, 148, 0.30);
    --warm: #DD9861;
    --warm-soft: rgba(221, 152, 97, 0.14);
    --warn: #E27262;
    --warn-soft: rgba(226, 114, 98, 0.14);
    --c0: #222521;
    --c1: #1E3B2F;
    --c2: #2A5F4A;
    --c3: #3E8E6D;
    --c4: #65C49D;
    --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.25), 0 6px 16px rgba(0, 0, 0, 0.20);
    --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.34), 0 2px 8px rgba(0, 0, 0, 0.22);
    --shadow-lg: 0 28px 72px rgba(0, 0, 0, 0.62), 0 4px 18px rgba(0, 0, 0, 0.35);
    --overlay: rgba(5, 6, 5, 0.72);
    --glow-1: rgba(98, 182, 148, 0.075);
    --glow-2: rgba(221, 152, 97, 0.055);
    --mark-bg: rgba(221, 152, 97, 0.28);
    --nav-bg: rgba(17, 18, 16, 0.84);
  }

  :root {
    --font-serif: "New York", "Iowan Old Style", "Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif;
    --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Segoe UI", sans-serif;
    --font-mono: "SF Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    --radius-lg: 18px;
    --radius-md: 12px;
    --radius-sm: 8px;
  }

  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html { background: var(--bg); }
  @media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    font-size: 14px;
    line-height: 1.6;
    overflow-x: hidden;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    transition: background .25s ease, color .25s ease;
  }
  body::before {
    content: "";
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background:
      radial-gradient(880px 420px at 8% -8%, var(--glow-1), transparent 68%),
      radial-gradient(760px 380px at 92% -10%, var(--glow-2), transparent 65%);
  }
  ::selection { background: var(--accent); color: #fff; }
  button { font-family: inherit; color: inherit; }
  .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .dot { opacity: .45; margin: 0 5px; }

  .wrap {
    max-width: 1140px;
    margin: 0 auto;
    padding: 40px 28px 80px;
  }

  /* ── 页眉 Masthead ───────────────────────────────────────────── */
  .masthead {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
    padding-bottom: 20px;
    margin-bottom: 0;
  }
  /* ── 吸顶模块导航（层级低于弹窗遮罩）────────────────────────── */
  .section-nav {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0 -8px 22px;
    padding: 10px 8px;
    background: var(--nav-bg);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    overflow-x: auto;
    scrollbar-width: none;
  }
  .section-nav::-webkit-scrollbar { display: none; }
  .section-nav a {
    color: var(--ink-2);
    text-decoration: none;
    font-size: 13px;
    font-weight: 500;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid transparent;
    white-space: nowrap;
    flex: none;
    transition: color .16s, background .16s, border-color .16s;
  }
  .section-nav a:hover {
    color: var(--ink);
    background: var(--surface-2);
    border-color: var(--border);
  }
  .section-nav a.active {
    color: var(--accent);
    background: var(--accent-soft);
    border-color: var(--accent-ring);
  }
  .eyebrow {
    font-family: var(--font-mono);
    font-size: 11px;
    letter-spacing: .14em;
    text-transform: uppercase;
    color: var(--accent);
    margin-bottom: 6px;
    font-weight: 500;
  }
  .brand-row {
    display: flex;
    align-items: baseline;
    gap: 14px;
    flex-wrap: wrap;
  }
  .brand-title {
    font-family: var(--font-serif);
    font-size: 34px;
    font-weight: 700;
    letter-spacing: -.02em;
    line-height: 1.1;
    margin: 0;
    color: var(--ink);
  }
  .brand-cn {
    font-family: var(--font-serif);
    font-size: 16px;
    color: var(--ink-2);
    font-weight: 400;
    letter-spacing: .04em;
  }
  .masthead-meta {
    margin-top: 8px;
    font-size: 12.5px;
    color: var(--ink-3);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 2px;
  }
  .masthead-actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .action-btn {
    height: 36px;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 0 13px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink-2);
    font-size: 13px;
    cursor: pointer;
    text-decoration: none;
    box-shadow: var(--shadow-sm);
    transition: border-color .18s, color .18s, background .18s, transform .12s;
  }
  .action-btn:hover {
    border-color: var(--border-strong);
    color: var(--ink);
    background: var(--surface-hover);
  }
  .action-btn:active { transform: scale(.97); }
  .action-btn.icon-only { width: 36px; padding: 0; justify-content: center; }
  select.action-btn {
    padding: 0 11px;
    font-family: inherit;
    font-weight: 500;
    appearance: auto;
  }
  .kbd {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--ink-3);
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 1px 5px;
    line-height: 1.3;
  }

  /* ── 5 栏一体指标带 ──────────────────────────────────────────── */
  .kpi-strip {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    overflow: hidden;
    margin-bottom: 20px;
  }
  .kpi {
    padding: 20px 22px;
    position: relative;
    transition: background .2s;
  }
  .kpi:not(:last-child)::after {
    content: "";
    position: absolute;
    top: 20px;
    bottom: 20px;
    right: 0;
    width: 1px;
    background: var(--border);
  }
  .kpi:hover { background: var(--surface-hover); }
  .kpi-label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--ink-3);
    font-weight: 500;
    letter-spacing: .02em;
  }
  .kpi-label svg { color: var(--accent); opacity: .85; flex: none; }
  .kpi-val {
    margin-top: 10px;
    font-family: var(--font-serif);
    font-size: 32px;
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -.02em;
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .kpi-unit {
    font-family: var(--font-sans);
    font-size: 13px;
    font-weight: 400;
    color: var(--ink-3);
  }
  .kpi-sub {
    margin-top: 7px;
    font-size: 11.5px;
    color: var(--ink-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kpi-accent .kpi-val { color: var(--accent); }
  .status-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
    margin-right: 4px;
    vertical-align: 1px;
  }
  .status-dot.idle { background: var(--warm); box-shadow: 0 0 0 3px var(--warm-soft); }

  /* ── 通用卡片 ────────────────────────────────────────────────── */
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: 24px 26px;
    box-shadow: var(--shadow-sm);
    scroll-margin-top: 66px;
    transition: border-color .2s, box-shadow .2s;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  .card-title-group {
    display: flex;
    align-items: baseline;
    gap: 10px;
    flex-wrap: wrap;
  }
  .card-title {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: .01em;
    color: var(--ink);
  }
  .card-count {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--ink-3);
    background: var(--surface-2);
    padding: 1px 8px;
    border-radius: 999px;
  }
  .card-sub {
    font-size: 12.5px;
    color: var(--ink-3);
  }
  .card-tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  /* 分段切换胶囊 */
  .seg-group {
    display: inline-flex;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 2px;
    gap: 2px;
  }
  .seg-btn {
    border: none;
    background: transparent;
    color: var(--ink-3);
    font-size: 12px;
    padding: 4px 11px;
    border-radius: 999px;
    cursor: pointer;
    transition: background .16s, color .16s;
  }
  .seg-btn:hover { color: var(--ink); }
  .seg-btn.active {
    background: var(--surface);
    color: var(--ink);
    font-weight: 500;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }

  .ghost-btn {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--ink-2);
    border-radius: 999px;
    padding: 4px 12px;
    font-size: 12px;
    cursor: pointer;
    transition: border-color .16s, color .16s, background .16s;
  }
  .ghost-btn:hover {
    border-color: var(--border-strong);
    color: var(--ink);
    background: var(--surface-2);
  }

  /* ── 热力图卡片 ──────────────────────────────────────────────── */
  .heatmap-card { margin-bottom: 20px; overflow: hidden; }
  .hm-scroll { width: 100%; max-width: 100%; overflow-x: auto; padding-bottom: 4px; -webkit-overflow-scrolling: touch; }
  .hm-grid {
    display: grid;
    grid-template-columns: 18px minmax(0, 1fr);
    column-gap: 8px;
    row-gap: 4px;
    align-items: stretch;
    min-width: 680px;
    padding: 2px 6px 2px 0;
  }
  .hm-scroll.is-half .hm-grid { min-width: 440px; max-width: 640px; }
  .hm-weekdays {
    display: grid;
    grid-template-rows: repeat(7, 1fr);
    gap: 3.5px;
    padding: 4px 0;
  }
  .hm-weekdays span {
    font-size: 10px;
    color: var(--ink-3);
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }
  .months { display: flex; gap: 3.5px; min-height: 15px; padding: 0 4px 0 3px; }
  .month-slot {
    flex: 1 1 0;
    min-width: 0;
    font-size: 10.5px;
    color: var(--ink-3);
    white-space: nowrap;
    overflow: visible;
  }
  .heatmap { display: flex; gap: 3.5px; padding: 4px 4px 4px 3px; }
  .week { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3.5px; }
  .hidden-w { display: none !important; }
  .cell {
    width: 100%;
    aspect-ratio: 1;
    min-height: 10px;
    border-radius: 3px;
    background: var(--c0);
    transition: transform .12s ease, box-shadow .12s ease;
  }
  .cell.empty { background: transparent; }
  .cell.lv1 { background: var(--c1); }
  .cell.lv2 { background: var(--c2); }
  .cell.lv3 { background: var(--c3); }
  .cell.lv4 { background: var(--c4); }
  .cell.is-today { box-shadow: 0 0 0 1.5px var(--surface), 0 0 0 3px var(--accent); }
  .cell.clickable { cursor: pointer; }
  .cell[data-tip]:hover { transform: scale(1.28); z-index: 2; position: relative; }
  .hm-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--ink-3);
  }
  .legend {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    color: var(--ink-3);
  }
  .legend .cell {
    flex: 0 0 auto;
    width: 11px;
    height: 11px;
    min-height: 11px;
    border-radius: 2.5px;
  }

  /* ── Bento 主网格 ────────────────────────────────────────────── */
  .bento-top {
    display: grid;
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    gap: 20px;
    margin-bottom: 20px;
    align-items: start;
  }
  .side-stack {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .bento-bottom {
    display: grid;
    grid-template-columns: minmax(0, 6fr) minmax(0, 6fr);
    gap: 20px;
    margin-top: 20px;
    align-items: start;
  }

  /* ── 日记流 ──────────────────────────────────────────────────── */
  .journal-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .journal-item {
    width: 100%;
    text-align: left;
    border: 1px solid transparent;
    background: transparent;
    border-radius: var(--radius-md);
    padding: 12px 14px;
    display: grid;
    grid-template-columns: 54px minmax(0, 1fr) 16px;
    gap: 14px;
    align-items: center;
    cursor: pointer;
    transition: background .16s, border-color .16s;
  }
  .journal-item:hover {
    background: var(--surface-2);
    border-color: var(--border);
  }
  .j-date-badge {
    width: 54px;
    padding: 6px 4px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    line-height: 1.15;
    transition: background .16s, border-color .16s;
  }
  .journal-item:hover .j-date-badge {
    background: var(--surface);
    border-color: var(--border-strong);
  }
  .j-month {
    font-size: 10px;
    color: var(--accent);
    font-weight: 600;
    letter-spacing: .04em;
  }
  .j-day {
    font-family: var(--font-serif);
    font-size: 20px;
    font-weight: 700;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
    margin: 1px 0;
  }
  .j-wd {
    font-size: 10px;
    color: var(--ink-3);
  }
  .j-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .j-full-date {
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }
  .j-words {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--ink-3);
  }
  .j-excerpt {
    margin: 0;
    font-size: 13.8px;
    line-height: 1.6;
    color: var(--ink);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .row-arrow {
    color: var(--ink-3);
    opacity: 0;
    transform: translateX(-4px);
    transition: opacity .16s, transform .16s, color .16s;
    display: inline-flex;
    align-items: center;
  }
  .journal-item:hover .row-arrow,
  .index-row:hover .row-arrow {
    opacity: 1;
    transform: translateX(0);
    color: var(--accent);
  }

  /* ── 价值观 & 职业索引卡 ─────────────────────────────────────── */
  .north-quote {
    margin: 0 0 16px;
    padding: 14px 16px;
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    border-left: 2.5px solid var(--accent);
    font-family: var(--font-serif);
    font-size: 14.5px;
    line-height: 1.75;
    color: var(--ink);
  }
  .index-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .index-row {
    width: 100%;
    text-align: left;
    border: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: var(--radius-md);
    padding: 13px 15px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    cursor: pointer;
    transition: background .16s, border-color .16s, transform .12s;
  }
  .index-row:hover {
    background: var(--surface-hover);
    border-color: var(--border-strong);
    transform: translateY(-1px);
  }
  .index-row-main { min-width: 0; flex: 1; }
  .index-row-title {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--ink);
    margin-bottom: 3px;
  }
  .index-row-sub {
    font-size: 12.8px;
    color: var(--ink-2);
    margin-bottom: 5px;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .index-row-meta {
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--ink-3);
  }
  .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 12px;
  }
  .soft-chip {
    font-size: 12px;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 3px 10px;
    border-radius: 999px;
    font-weight: 500;
  }

  /* ── 思考随笔阅览室 ──────────────────────────────────────────── */
  .filter-input {
    height: 30px;
    width: 175px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--ink);
    padding: 0 12px;
    font-size: 12.5px;
    outline: none;
    transition: border-color .18s, background .18s, width .2s;
  }
  .filter-input::placeholder { color: var(--ink-3); }
  .filter-input:focus {
    border-color: var(--accent);
    background: var(--surface);
    width: 210px;
  }
  .thoughts-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .thought-card {
    text-align: left;
    border: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: var(--radius-md);
    padding: 16px 18px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 10px;
    cursor: pointer;
    transition: background .16s, border-color .16s, transform .14s, box-shadow .16s;
  }
  .thought-card:hover {
    background: var(--surface-hover);
    border-color: var(--border-strong);
    transform: translateY(-2px);
    box-shadow: var(--shadow-sm);
  }
  .tc-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .tc-title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.45;
    color: var(--ink);
    transition: color .15s;
  }
  .thought-card:hover .tc-title { color: var(--accent); }
  .tc-excerpt {
    margin: 0;
    font-size: 13px;
    line-height: 1.65;
    color: var(--ink-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .tc-foot {
    font-size: 11.5px;
    color: var(--ink-3);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    margin-top: auto;
  }

  /* ── 状态胶囊 ────────────────────────────────────────────────── */
  .pill {
    display: inline-flex;
    align-items: center;
    white-space: nowrap;
    font-size: 11px;
    font-weight: 500;
    padding: 2px 9px;
    border-radius: 999px;
    line-height: 1.5;
    flex: none;
  }
  .pill-active, .pill-done, .pill-accent { background: var(--accent-soft); color: var(--accent); }
  .pill-pending { background: var(--warm-soft); color: var(--warm); }
  .pill-warn { background: var(--warn-soft); color: var(--warn); }
  .pill-closed, .pill-muted, .pill-neutral { background: var(--surface-3); color: var(--ink-2); }

  /* ── 决策日志 ────────────────────────────────────────────────── */
  .decision-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .decision-item {
    width: 100%;
    text-align: left;
    border: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: var(--radius-md);
    padding: 15px 17px;
    cursor: pointer;
    transition: background .16s, border-color .16s, transform .14s;
  }
  .decision-item:hover {
    background: var(--surface-hover);
    border-color: var(--border-strong);
    transform: translateY(-1px);
  }
  .dec-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 6px;
  }
  .dec-title {
    font-size: 14.5px;
    font-weight: 600;
    line-height: 1.45;
    color: var(--ink);
  }
  .decision-item:hover .dec-title { color: var(--accent); }
  .dec-excerpt {
    margin: 0 0 10px;
    font-size: 13px;
    line-height: 1.62;
    color: var(--ink-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .dec-foot {
    display: flex;
    align-items: center;
    font-size: 11.5px;
    color: var(--ink-3);
  }
  .bf-tag { font-weight: 500; }
  .bf-done { color: var(--accent); }
  .bf-pending { color: var(--warm); }
  .bf-due, .bf-warn { color: var(--warn); }
  .bf-muted { color: var(--ink-3); }

  /* ── 人生里程碑时间线 ────────────────────────────────────────── */
  .ms-timeline {
    list-style: none;
    margin: 4px 0 0;
    padding: 0;
    position: relative;
  }
  .ms-timeline::before {
    content: "";
    position: absolute;
    left: 6px;
    top: 8px;
    bottom: 8px;
    width: 1.5px;
    background: var(--border-strong);
  }
  .ms-item {
    position: relative;
    padding: 0 0 22px 26px;
  }
  .ms-item:last-child { padding-bottom: 2px; }
  .ms-node {
    position: absolute;
    left: 1px;
    top: 5px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--surface);
    border: 2px solid var(--accent);
  }
  .ms-item.is-latest .ms-node {
    background: var(--accent);
    box-shadow: 0 0 0 4px var(--accent-soft);
  }
  .ms-date {
    font-size: 11.5px;
    color: var(--accent);
    font-weight: 500;
    margin-bottom: 3px;
  }
  .ms-event {
    font-family: var(--font-serif);
    font-size: 15.5px;
    font-weight: 700;
    color: var(--ink);
    line-height: 1.4;
  }
  .ms-note {
    margin: 5px 0 0;
    font-size: 13px;
    line-height: 1.68;
    color: var(--ink-2);
  }

  .empty-note {
    padding: 24px 12px;
    text-align: center;
    font-size: 13px;
    color: var(--ink-3);
  }

  footer {
    margin-top: 44px;
    padding-top: 20px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--ink-3);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  footer code {
    font-family: var(--font-mono);
    font-size: 11.5px;
    background: var(--surface-2);
    padding: 2px 7px;
    border-radius: 5px;
    color: var(--ink-2);
  }

  /* ── 悬浮提示 ────────────────────────────────────────────────── */
  #tooltip {
    position: fixed;
    display: none;
    pointer-events: none;
    z-index: 50;
    background: var(--ink);
    color: var(--bg);
    border-radius: 8px;
    padding: 6px 11px;
    font-size: 12px;
    white-space: nowrap;
    transform: translate(-50%, -100%);
    box-shadow: var(--shadow-md);
  }

  /* ── 阅读器弹窗 ──────────────────────────────────────────────── */
  #overlay {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: var(--overlay);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    display: none;
    align-items: flex-start;
    justify-content: center;
    padding: 4vh 16px;
  }
  #overlay.open { display: flex; }
  #modal {
    position: relative;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 20px;
    max-width: 820px;
    width: 100%;
    max-height: 92vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: var(--shadow-lg);
    animation: modalIn .18s cubic-bezier(.16, 1, .3, 1);
  }
  @keyframes modalIn {
    from { opacity: 0; transform: translateY(10px) scale(.985); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  .modal-progress {
    height: 2.5px;
    background: var(--surface-2);
    flex: none;
  }
  #modal-progress-bar {
    height: 100%;
    background: var(--accent);
    transform-origin: left center;
    transform: scaleX(0);
    transition: transform .08s linear;
  }
  #modal header {
    padding: 22px 32px 18px;
    border-bottom: 1px solid var(--border);
    flex: none;
  }
  .modal-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }
  .modal-cat {
    font-size: 11.5px;
    font-weight: 600;
    letter-spacing: .06em;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 2px 10px;
    border-radius: 999px;
  }
  .modal-controls {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .font-btn {
    height: 28px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--ink-2);
    font-size: 12px;
    cursor: pointer;
    transition: border-color .15s, color .15s;
  }
  .font-btn:hover:not(:disabled) { border-color: var(--border-strong); color: var(--ink); }
  .font-btn:disabled { opacity: .4; cursor: default; }
  #modal-close {
    height: 28px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--ink-2);
    font-size: 12px;
    cursor: pointer;
    transition: border-color .15s, color .15s;
  }
  #modal-close:hover { border-color: var(--border-strong); color: var(--ink); }
  #modal-title {
    margin: 0;
    font-family: var(--font-serif);
    font-size: 25px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--ink);
  }
  #modal-meta {
    margin-top: 8px;
    font-family: var(--font-mono);
    font-size: 12px;
    color: var(--ink-3);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
  }
  #modal-sameday {
    padding: 10px 32px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    flex: none;
  }
  #modal-sameday[hidden] { display: none; }
  .sameday-label { font-size: 11.5px; color: var(--ink-3); font-weight: 500; }
  .sameday-chip {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink-2);
    border-radius: 999px;
    padding: 3px 10px;
    font-size: 12px;
    cursor: pointer;
  }
  .sameday-chip.active {
    border-color: var(--accent);
    color: var(--accent);
    background: var(--accent-soft);
    font-weight: 500;
  }

  /* ── 阅读器正文排版 Prose ────────────────────────────────────── */
  #modal-body {
    padding: 26px 36px 34px;
    overflow-y: auto;
    line-height: 1.85;
    font-size: 15.8px;
    color: var(--ink);
    flex: 1;
  }
  #modal-body > :first-child { margin-top: 0; }
  #modal-body p { margin: 0 0 1.05em; }
  #modal-body h2 {
    font-family: var(--font-serif);
    font-size: 1.32em;
    font-weight: 700;
    margin: 1.7em 0 .65em;
    padding-bottom: .32em;
    border-bottom: 1px solid var(--border);
    line-height: 1.35;
  }
  #modal-body h3 {
    font-family: var(--font-serif);
    font-size: 1.14em;
    font-weight: 700;
    margin: 1.45em 0 .5em;
    line-height: 1.4;
  }
  #modal-body h4, #modal-body h5 {
    font-size: 1.02em;
    font-weight: 600;
    margin: 1.25em 0 .4em;
    color: var(--ink);
  }
  #modal-body .anchor-flash {
    background: var(--mark-bg);
    border-radius: 6px;
    transition: background .6s ease;
  }
  #modal-body strong { font-weight: 650; color: var(--ink); }
  #modal-body blockquote {
    margin: 1.15em 0;
    padding: 12px 18px;
    border-left: 3px solid var(--accent);
    background: var(--surface-2);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    color: var(--ink-2);
  }
  #modal-body blockquote p:last-child { margin-bottom: 0; }
  #modal-body ul, #modal-body ol {
    margin: .5em 0 1.1em;
    padding-left: 1.45em;
  }
  #modal-body li { margin: .38em 0; }
  #modal-body li::marker { color: var(--accent); font-weight: 600; }
  #modal-body li.task { list-style: none; margin-left: -1.45em; }
  #modal-body li.task label {
    display: flex;
    align-items: flex-start;
    gap: 9px;
  }
  #modal-body li.task input[type="checkbox"] {
    margin-top: 6px;
    accent-color: var(--accent);
    flex: none;
  }
  #modal-body pre {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: 14px 16px;
    overflow-x: auto;
    margin: 1.1em 0;
    line-height: 1.65;
  }
  #modal-body code {
    font-family: var(--font-mono);
    font-size: .86em;
  }
  #modal-body p code, #modal-body li code, #modal-body td code {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 1px 6px;
  }
  #modal-body a {
    color: var(--accent);
    text-decoration: underline;
    text-decoration-color: var(--accent-ring);
    text-underline-offset: 3px;
    transition: text-decoration-color .15s;
  }
  #modal-body a:hover { text-decoration-color: var(--accent); }
  #modal-body a.code-link { text-decoration: none; }
  #modal-body a.code-link code {
    color: var(--accent);
    border-color: var(--accent-ring);
    background: var(--accent-soft);
    transition: background .15s, border-color .15s;
  }
  #modal-body a.code-link:hover code {
    border-color: var(--accent);
  }
  #modal-body::-webkit-scrollbar,
  #search-results::-webkit-scrollbar,
  .table-wrap::-webkit-scrollbar,
  .hm-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
  #modal-body::-webkit-scrollbar-track,
  #search-results::-webkit-scrollbar-track,
  .table-wrap::-webkit-scrollbar-track,
  .hm-scroll::-webkit-scrollbar-track { background: transparent; }
  #modal-body::-webkit-scrollbar-thumb,
  #search-results::-webkit-scrollbar-thumb,
  .table-wrap::-webkit-scrollbar-thumb,
  .hm-scroll::-webkit-scrollbar-thumb {
    background: var(--border-strong);
    border-radius: 999px;
    border: 2px solid transparent;
    background-clip: padding-box;
  }
  #modal-body td.col-date {
    white-space: nowrap;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--ink-3);
    font-size: .92em;
  }
  .search-title mark {
    background: var(--mark-bg);
    color: var(--ink);
    border-radius: 3px;
    padding: 0 2px;
  }
  #modal-body hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 1.8em 0;
  }
  #modal-body div.math {
    display: block;
    text-align: center;
    padding: 16px 18px;
    margin: 1.25em 0;
    font-size: 1.12em;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    overflow-x: auto;
  }
  #modal-body .math {
    font-family: "New York", "Times New Roman", "Songti SC", serif;
    font-style: italic;
    color: var(--accent);
  }
  #modal-body .table-wrap {
    width: 100%;
    overflow-x: auto;
    margin: 1.2em 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }
  #modal-body table {
    width: 100%;
    border-collapse: collapse;
    font-size: .88em;
    line-height: 1.6;
  }
  #modal-body thead { background: var(--surface-2); }
  #modal-body th {
    text-align: left;
    padding: 10px 13px;
    font-weight: 600;
    color: var(--ink-2);
    border-bottom: 1px solid var(--border-strong);
    white-space: nowrap;
  }
  #modal-body td {
    padding: 10px 13px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }
  #modal-body tbody tr:last-child td { border-bottom: none; }
  #modal-body tbody tr:hover { background: var(--surface-2); }

  /* 阅读器底部上下篇 */
  #modal-nav {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    padding: 12px 24px;
    border-top: 1px solid var(--border);
    background: var(--surface-2);
    flex: none;
  }
  #modal-nav[hidden] { display: none; }
  .nav-btn {
    border: 1px solid var(--border);
    background: var(--surface);
    border-radius: var(--radius-sm);
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    cursor: pointer;
    text-align: left;
    min-width: 0;
    transition: border-color .15s;
  }
  .nav-btn.next { text-align: right; }
  .nav-btn:hover:not(:disabled) { border-color: var(--accent); }
  .nav-btn:disabled { opacity: .45; cursor: default; }
  .nav-dir { font-size: 11px; color: var(--ink-3); }
  .nav-name {
    font-size: 13px;
    font-weight: 500;
    color: var(--ink);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── 全局搜索面板 ────────────────────────────────────────────── */
  #search-overlay {
    position: fixed;
    inset: 0;
    z-index: 45;
    background: var(--overlay);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
    display: none;
    align-items: flex-start;
    justify-content: center;
    padding: 10vh 16px;
  }
  #search-overlay.open { display: flex; }
  .search-box {
    width: 100%;
    max-width: 620px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: var(--shadow-lg);
    animation: modalIn .15s ease;
  }
  .search-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 18px;
    border-bottom: 1px solid var(--border);
    color: var(--ink-3);
  }
  #search-input {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--ink);
    font-size: 15px;
    outline: none;
  }
  #search-input::placeholder { color: var(--ink-3); }
  #search-results {
    max-height: 54vh;
    overflow-y: auto;
    padding: 8px;
  }
  .search-item {
    width: 100%;
    text-align: left;
    border: none;
    background: transparent;
    border-radius: 10px;
    padding: 10px 12px;
    cursor: pointer;
    display: block;
    transition: background .12s;
  }
  .search-item.active, .search-item:hover { background: var(--surface-2); }
  .search-item-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }
  .search-cat {
    font-size: 10.5px;
    color: var(--accent);
    background: var(--accent-soft);
    padding: 1px 7px;
    border-radius: 999px;
    flex: none;
  }
  .search-title {
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
    flex: 1;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .search-date {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--ink-3);
    flex: none;
  }
  .search-snippet {
    font-size: 12.5px;
    color: var(--ink-2);
    line-height: 1.55;
  }
  .search-snippet mark {
    background: var(--mark-bg);
    color: var(--ink);
    border-radius: 3px;
    padding: 0 2px;
  }
  .search-empty {
    padding: 28px 12px;
    text-align: center;
    color: var(--ink-3);
    font-size: 13px;
  }
  .search-foot {
    padding: 9px 16px;
    border-top: 1px solid var(--border);
    background: var(--surface-2);
    font-size: 11.5px;
    color: var(--ink-3);
    display: flex;
    gap: 14px;
  }

  /* ── 响应式适配 ──────────────────────────────────────────────── */
  @media (max-width: 960px) {
    .kpi-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .kpi:nth-child(3)::after { display: none; }
    .kpi:nth-child(n+4) { border-top: 1px solid var(--border); }
    .bento-top, .bento-bottom { grid-template-columns: 1fr; }
  }
  @media (max-width: 680px) {
    .wrap { padding: 24px 16px 56px; }
    .brand-title { font-size: 28px; }
    .kbd { display: none; }
    .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .kpi::after { display: none; }
    .kpi { padding: 16px 16px; border-bottom: 1px solid var(--border); }
    .kpi:nth-child(odd):not(:last-child) { border-right: 1px solid var(--border); }
    .kpi:last-child { grid-column: 1 / -1; border-bottom: none; }
    .journal-item { grid-template-columns: 48px minmax(0, 1fr); gap: 12px; padding: 10px 8px; }
    .j-date-badge { width: 48px; }
    .row-arrow { display: none; }
    .thoughts-grid { grid-template-columns: 1fr; }
    .card { padding: 18px 16px; }
    #modal header { padding: 18px 20px 14px; }
    #modal-body { padding: 20px 20px 28px; }
    #modal-sameday { padding: 8px 20px; }
    #modal-title { font-size: 21px; }
    .filter-input { width: 100%; }
    .filter-input:focus { width: 100%; }
  }
</style>
</head>
<body>
<div class="wrap" id="top">
  <header class="masthead">
    <div>
      <div class="eyebrow">PERSONAL ARCHIVE · __YEAR__</div>
      <div class="brand-row">
        <h1 class="brand-title">my-life</h1>
        <span class="brand-cn" data-i18n="brandSub">人生档案与自省书房</span>
      </div>
      <div class="masthead-meta">
        <span class="mono">生成于 __GEN__</span>
        <span class="dot">·</span>
        <span>__DAYS_TOTAL__ 篇日记</span>
        <span class="dot">·</span>
        <span>__THOUGHTS_COUNT__ 篇思考</span>
        <span class="dot">·</span>
        <span>__DECISIONS_COUNT__ 条决策</span>
      </div>
    </div>
    <div class="masthead-actions">
      <button id="search-trigger" class="action-btn" title="全文搜索（⌘K 或 /）">
        __ICON_SEARCH__
        <span data-i18n="searchBtn">搜索</span>
        <span class="kbd">⌘K</span>
      </button>
      <select id="lang-select" class="action-btn" aria-label="Language" title="Language / 语言 / 言語">
        <option value="auto">Auto</option>
        <option value="zh">中文</option>
        <option value="en">English</option>
        <option value="ja">日本語</option>
      </select>
      <button id="theme-toggle" class="action-btn" title="切换浅色 / 深色主题"></button>
      <a class="action-btn icon-only" href="https://github.com/caseclose/vice-life-hud" target="_blank" rel="noopener noreferrer" title="在 GitHub 查看开源仓库" aria-label="GitHub 仓库">
        __ICON_GITHUB__
      </a>
    </div>
  </header>

  <nav class="section-nav" aria-label="模块导航">
    <a href="#top" class="active" data-i18n="navOverview">概览</a>
    <a href="#sec-heat" data-i18n="navHeat">写作脉络</a>
    <a href="#sec-journal" data-i18n="navJournal">日记</a>
    <a href="#sec-values" data-i18n="navValues">价值观</a>
    <a href="#sec-work" data-i18n="navWork">职业与科研</a>
    <a href="#sec-thoughts" data-i18n="navThoughts">思考随笔</a>
    <a href="#sec-decisions" data-i18n="navDecisions">决策日志</a>
    <a href="#sec-milestones" data-i18n="navMilestones">人生里程碑</a>
  </nav>

  <section class="kpi-strip" aria-label="核心写作指标">
    <div class="kpi">
      <div class="kpi-label">__ICON_BOOK__<span data-i18n="kpiDays">累计日记天数</span></div>
      <div class="kpi-val">__DAYS_TOTAL__<span class="kpi-unit" data-i18n="unitDay">天</span></div>
      <div class="kpi-sub mono">始于 __FIRST_DATE__</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">__ICON_CALENDAR__<span data-i18n="kpiRecent">近一年写作天数</span></div>
      <div class="kpi-val">__DAYS_RECENT__<span class="kpi-unit" data-i18n="unitDay">天</span></div>
      <div class="kpi-sub" data-i18n="kpiRecentSub">滚动 365 天活跃</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">__ICON_FLAME__<span data-i18n="kpiStreak">当前连续天数</span></div>
      <div class="kpi-val">__STREAK__<span class="kpi-unit" data-i18n="unitDay">天</span></div>
      <div class="kpi-sub"><span class="status-dot __STREAK_DOT_CLS__"></span>__STREAK_SUB__</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">__ICON_MOUNTAIN__<span data-i18n="kpiLongest">最长连续天数</span></div>
      <div class="kpi-val">__LONGEST__<span class="kpi-unit" data-i18n="unitDay">天</span></div>
      <div class="kpi-sub" data-i18n="kpiLongestSub">历史最佳纪录</div>
    </div>
    <div class="kpi kpi-accent">
      <div class="kpi-label">__ICON_FEATHER__<span data-i18n="kpiWords">累计记录字数</span></div>
      <div class="kpi-val">__WORDS__</div>
      <div class="kpi-sub">日记 __JWORDS__ · 随笔 __TWORDS__</div>
    </div>
  </section>

  <section class="card heatmap-card" id="sec-heat" aria-label="写作脉络热力图">
    <div class="card-head">
      <div class="card-title-group">
        <h2 class="card-title" data-i18n="heatTitle">写作脉络</h2>
        <span class="card-sub" data-i18n="heatSub">有记录的格子均可点击直达当日内容</span>
      </div>
      <div class="card-tools">
        <div class="seg-group" role="tablist" aria-label="热力图时间范围">
          <button class="seg-btn active" data-hm-range="year" data-i18n="hmYear">近一年</button>
          <button class="seg-btn" data-hm-range="half" data-i18n="hmHalf">近半年</button>
        </div>
      </div>
    </div>
    <div class="hm-scroll" id="heatmap-scroll" data-weeks="__TOTAL_WEEKS__">
      <div class="hm-grid">
        <div></div>
        <div class="months">__MONTHS__</div>
        <div class="hm-weekdays" aria-hidden="true">
          <span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span></span>
        </div>
        <div class="heatmap">__HEATMAP__</div>
      </div>
    </div>
    <div class="hm-footer">
      <div>活跃日均约 <strong class="mono">__AVG_WORDS__</strong> 字 · 累计 <strong class="mono">__ALL_DOC_COUNT__</strong> 篇归档文档</div>
      <div class="legend"><span data-i18n="legendLess">少</span>
        <span class="cell"></span><span class="cell lv1"></span><span class="cell lv2"></span><span class="cell lv3"></span><span class="cell lv4"></span>
      <span data-i18n="legendMore">多</span></div>
    </div>
  </section>

  <div class="bento-top">
    <section class="card" id="sec-journal" aria-label="最近日记">
      <div class="card-head">
        <div class="card-title-group">
          <h2 class="card-title" data-i18n="navJournal">日记</h2>
          <span class="card-count">__DAYS_TOTAL__</span>
          <span class="card-sub mono">__JOURNAL_UPDATED__</span>
        </div>
        <div class="card-tools">
          __JOURNAL_EXPAND_BTN__
        </div>
      </div>
      <div class="journal-list">__JOURNAL_LIST__</div>
    </section>

    <div class="side-stack">
      <section class="card" id="sec-values" aria-label="价值观">
        <div class="card-head">
          <div class="card-title-group">
            <h2 class="card-title" data-i18n="navValues">价值观</h2>
            <span class="card-sub mono">__VALUES_UPDATED__</span>
          </div>
          <span class="card-sub" style="display:inline-flex;align-items:center;gap:4px;">__ICON_COMPASS__ <span data-i18n="valuesCompass">个人坐标系</span></span>
        </div>
        __VALUES_QUOTE__
        <div class="index-list">__VALUES_LIST__</div>
      </section>

      <section class="card" id="sec-work" aria-label="职业与科研">
        <div class="card-head">
          <div class="card-title-group">
            <h2 class="card-title" data-i18n="navWork">职业与科研</h2>
            <span class="card-sub mono">__WORK_UPDATED__</span>
          </div>
        </div>
        __WORK_CHIPS__
        <div class="index-list">__WORK_LIST__</div>
      </section>
    </div>
  </div>

  <section class="card" id="sec-thoughts" aria-label="思考随笔">
    <div class="card-head">
      <div class="card-title-group">
        <h2 class="card-title" data-i18n="navThoughts">思考随笔</h2>
        <span class="card-count">__THOUGHTS_COUNT__</span>
        <span class="card-sub mono">__THOUGHTS_UPDATED__</span>
      </div>
      <div class="card-tools">
        <input id="thought-filter" class="filter-input" type="search" placeholder="筛选标题或摘要…" data-i18n-ph="thoughtFilterPh" aria-label="筛选思考随笔">
        <div class="seg-group" aria-label="思考随笔排序">
          <button class="seg-btn active" data-thought-sort="desc" data-i18n="sortDesc">最新</button>
          <button class="seg-btn" data-thought-sort="asc" data-i18n="sortAsc">最早</button>
          <button class="seg-btn" data-thought-sort="words" data-i18n="sortWords">字数</button>
        </div>
      </div>
    </div>
    <div id="thoughts-grid" class="thoughts-grid">__THOUGHTS_HTML__</div>
    <div id="thought-empty" class="empty-note" hidden data-i18n="thoughtEmpty">没有匹配的思考随笔</div>
  </section>

  <div class="bento-bottom">
    <section class="card" id="sec-decisions" aria-label="决策日志">
      <div class="card-head">
        <div class="card-title-group">
          <h2 class="card-title" data-i18n="navDecisions">决策日志</h2>
          <span class="card-count">__DECISIONS_COUNT__</span>
          <span class="card-sub mono">__DECISIONS_UPDATED__</span>
        </div>
        <div class="card-tools">__DEC_SUMMARY_BADGE__</div>
      </div>
      <div class="decision-list">__DECISIONS_HTML__</div>
    </section>

    <section class="card" id="sec-milestones" aria-label="人生里程碑">
      <div class="card-head">
        <div class="card-title-group">
          <h2 class="card-title" data-i18n="navMilestones">人生里程碑</h2>
          <span class="card-count">__MILESTONES_COUNT__</span>
          <span class="card-sub mono">__MILESTONES_UPDATED__</span>
        </div>
      </div>
      __MILESTONES_HTML__
    </section>
  </div>

  <footer>
    <span data-i18n="footerLocal">纯本地生成，无外网请求，个人数据不离开本机。</span>
    <span><code>python3 tools/build_dashboard.py</code> · <a href="https://caseclose.github.io/vice-life-hud/" target="_blank" rel="noopener noreferrer" style="color:inherit">Homepage ↗</a> · <a href="https://github.com/caseclose/vice-life-hud" target="_blank" rel="noopener noreferrer" style="color:inherit">GitHub ↗</a></span>
  </footer>
</div>

<div id="tooltip"></div>

<div id="overlay" role="dialog" aria-modal="true" aria-labelledby="modal-title">
  <div id="modal">
    <div class="modal-progress"><div id="modal-progress-bar"></div></div>
    <header>
      <div class="modal-topbar">
        <span id="modal-cat" class="modal-cat"></span>
        <div class="modal-controls">
          <button id="font-dec" class="font-btn" title="A-">A-</button>
          <button id="font-inc" class="font-btn" title="A+">A+</button>
          <button id="modal-close" title="Esc">__ICON_CLOSE__<span>Esc</span></button>
        </div>
      </div>
      <h2 id="modal-title"></h2>
      <div id="modal-meta"></div>
    </header>
    <div id="modal-sameday" hidden></div>
    <article id="modal-body"></article>
    <nav id="modal-nav" hidden aria-label="上下篇导航"></nav>
  </div>
</div>

<div id="search-overlay" role="dialog" aria-modal="true" aria-label="全局全文搜索">
  <div class="search-box">
    <div class="search-head">
      __ICON_SEARCH__
      <input id="search-input" type="search" placeholder="搜索所有日记、思考随笔、决策与原则…" data-i18n-ph="searchPh" autocomplete="off">
      <span class="kbd">Esc</span>
    </div>
    <div id="search-results"></div>
    <div class="search-foot">
      <span data-i18n="searchMove">↑↓ 选择</span>
      <span data-i18n="searchOpen">Enter 打开</span>
      <span data-i18n="searchClose">Esc 关闭</span>
    </div>
  </div>
</div>

<script>__JS__</script>
</body>
</html>"""

    js_filled = (
        JS.replace("__DATA__", data_json)
        .replace("__SUN_ICON__", ICONS["sun"])
        .replace("__MOON_ICON__", ICONS["moon"])
    )

    replacements = {
        "__YEAR__": str(date.today().year),
        "__GEN__": gen_time,
        "__DAYS_TOTAL__": str(len(entries)),
        "__DAYS_RECENT__": str(recent_writing_days),
        "__STREAK__": str(cur_streak),
        "__STREAK_SUB__": streak_sub,
        "__STREAK_DOT_CLS__": "" if today_done else "idle",
        "__LONGEST__": str(longest),
        "__WORDS__": f"{total_words:,}",
        "__JWORDS__": f"{journal_words:,}",
        "__TWORDS__": f"{thoughts_words:,}",
        "__FIRST_DATE__": first_journal_date,
        "__AVG_WORDS__": f"{avg_words_per_active:,}",
        "__ALL_DOC_COUNT__": str(len(all_docs)),
        "__TOTAL_WEEKS__": str(total_weeks),
        "__MONTHS__": months,
        "__HEATMAP__": heatmap,
        "__JOURNAL_UPDATED__": fmt_short_date(journal_updated),
        "__JOURNAL_EXPAND_BTN__": journal_expand_btn,
        "__JOURNAL_LIST__": journal_list_html,
        "__VALUES_UPDATED__": fmt_short_date(values_updated),
        "__VALUES_QUOTE__": values_quote_html,
        "__VALUES_LIST__": values_list_html,
        "__WORK_UPDATED__": fmt_short_date(work_updated),
        "__WORK_CHIPS__": work_chips_html,
        "__WORK_LIST__": work_list_html,
        "__THOUGHTS_COUNT__": str(len(thoughts)),
        "__THOUGHTS_UPDATED__": fmt_short_date(thoughts_updated),
        "__THOUGHTS_HTML__": thoughts_html,
        "__DECISIONS_COUNT__": str(len(decisions)),
        "__DECISIONS_UPDATED__": fmt_short_date(decisions_updated),
        "__DEC_SUMMARY_BADGE__": dec_summary_badge,
        "__DECISIONS_HTML__": decisions_html,
        "__MILESTONES_COUNT__": str(len(milestones)),
        "__MILESTONES_UPDATED__": fmt_short_date(milestones_updated),
        "__MILESTONES_HTML__": milestones_html,
        "__ICON_SEARCH__": ICONS["search"],
        "__ICON_GITHUB__": ICONS["github"],
        "__ICON_BOOK__": ICONS["book"],
        "__ICON_CALENDAR__": ICONS["calendar"],
        "__ICON_FLAME__": ICONS["flame"],
        "__ICON_MOUNTAIN__": ICONS["mountain"],
        "__ICON_FEATHER__": ICONS["feather"],
        "__ICON_COMPASS__": ICONS["compass"],
        "__ICON_CLOSE__": ICONS["close"],
        "__JS__": js_filled,
    }
    for k, v in replacements.items():
        page = page.replace(k, v)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(page, encoding="utf-8")
    print(f"已生成 {OUT}")
    parts = [f"日记 {journal_words}", f"随笔 {thoughts_words}"]
    print(f"统计：{len(entries)} 天日记 / 总字数 {total_words}（{' + '.join(parts)}）/ 当前连续 {cur_streak} 天")


if __name__ == "__main__":
    for _stream in (sys.stdout, sys.stderr):
        try:
            _stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    sys.exit(main())
