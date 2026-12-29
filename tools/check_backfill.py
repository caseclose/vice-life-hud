#!/usr/bin/env python3
"""检查决策日志里该回填的「实际结果」有没有漏。

用法: python3 tools/check_backfill.py [--today YYYY-MM-DD]
退出码: 0 = 没有逾期；1 = 有逾期，或该设回填时间的决策没设。

判定规则（对应 decisions/README.md）:
- 状态含「已放弃」的决策不再检查，放弃本身就是结论。
- 回填时间从「（YYYY-MM 回填）」这类标记里读；没有标记却还空着的，算「缺回填时间」。
- 「实际结果」只剩「（2027-01 回填）」这种占位符，等于没回填。
- 回填月份到了就算到期，不再等到月底——那个月本来就是要拿来核对的。
"""
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DECISIONS = ROOT / "decisions"

PLACEHOLDER = re.compile(r"^[（(][^）)]*回填[^）)]*[）)]$")
DUE_MARK = re.compile(r"[（(]?\s*(\d{4})-(\d{1,2})\s*回填")


def parse_sections(text):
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


def is_blank(body):
    """正文为空，或只剩「（…回填…）」占位符——都算没填。"""
    lines = [ln.strip() for ln in body.splitlines() if ln.strip()]
    if not lines:
        return True
    return all(PLACEHOLDER.match(ln.lstrip("-* ").strip()) for ln in lines)


def load(path):
    text = path.read_text(encoding="utf-8")
    sec = parse_sections(text)
    head = {}

    m = re.search(r"^-\s*日期：\s*(\d{4})-(\d{2})-(\d{2})", text, re.M)
    if m:
        head["date"] = date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    m = re.search(r"^-\s*状态：\s*(.+)$", text, re.M)
    head["status"] = m.group(1).strip() if m else ""
    head["result"] = sec.get("实际结果", "")
    head["rethink"] = sec.get("如果重来", "")
    m = DUE_MARK.search(head["result"])
    head["due"] = (int(m.group(1)), int(m.group(2))) if m else None
    head["path"] = path.relative_to(DECISIONS.parent).as_posix()
    return head


def months_until(due, today):
    return (due[0] - today.year) * 12 + (due[1] - today.month)


def main(argv):
    today = date.today()
    if "--today" in argv:
        y, m, d = argv[argv.index("--today") + 1].split("-")
        today = date(int(y), int(m), int(d))

    files = sorted(DECISIONS.rglob("*.md")) if DECISIONS.exists() else []
    files = [p for p in files if p.name != "README.md"]

    overdue, due_now, pending, done, unknown = [], [], [], [], []
    for p in files:
        d = load(p)
        if "放弃" in d["status"]:
            continue
        filled = not is_blank(d["result"])
        if filled:
            done.append(d)
        elif d["due"] is None:
            unknown.append(d)
        else:
            gap = months_until(d["due"], today)
            if gap < 0:
                overdue.append((d, gap))
            elif gap == 0:
                due_now.append(d)
            else:
                pending.append((d, gap))

    print(f"决策回填检查 · {today.isoformat()}")
    print(f"逾期 {len(overdue)} 条 / 本月到期 {len(due_now)} 条 / 未到期 {len(pending)} 条"
          f" / 已回填 {len(done)} 条 / 缺回填时间 {len(unknown)} 条")
    print()

    def show(item, gap=None, mark="  "):
        d, path = item, item["path"]
        line = f"{mark}{path}"
        print(line)
        bits = []
        if d.get("date"):
            bits.append(f"决策日 {d['date'].isoformat()}")
        if d["due"]:
            bits.append(f"回填月份 {d['due'][0]}-{d['due'][1]:02d}")
        if gap is not None:
            bits.append(f"已过去 {-gap} 个月" if gap < 0 else f"还有 {gap} 个月")
        if bits:
            print("     " + " · ".join(bits))
        todo = [name for name, body in (("实际结果", d["result"]), ("如果重来", d["rethink"]))
                if is_blank(body)]
        if todo:
            print("     待回填：" + "、".join(todo))

    if overdue:
        print("⚠️  已逾期，该回填了")
        for d, gap in overdue:
            show(d, gap, "   ")
        print()
    if due_now:
        print("📌 本月到期")
        for d in due_now:
            show(d, 0, "   ")
        print()
    if unknown:
        print("❓ 没写回填时间（decisions/README.md 要求写「（YYYY-MM 回填）」）")
        for d in unknown:
            show(d, None, "   ")
        print()
    if pending:
        print("✅ 未到期")
        for d, gap in pending:
            show(d, gap, "   ")
        print()
    if done:
        print("☑️  已回填")
        for d in done:
            print(f"   {d['path']}")
        print()

    if not files:
        print("decisions/ 下还没有决策，不用检查。")
        return 0

    return 1 if (overdue or unknown) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
