#!/usr/bin/env python3
"""列出 AI 建议台账里悬太久的建议。

用法: python3 tools/check_advice.py [--days 14] [--today YYYY-MM-DD]
退出码: 0 = 没有超期待定；1 = 有超期待定。

台账格式见 thoughts/AI建议台账.md。只读：不修改文件、不发通知。
"""
import argparse
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / "thoughts" / "AI建议台账.md"
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
OPEN_STATES = {"待定", "待观察", ""}


def parse_rows(text):
    """从 markdown 表格里取出建议行，跳过表头和分隔行。"""
    rows = []
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 4:
            continue
        if not DATE_RE.match(cells[0]):
            continue  # 表头或分隔行
        rows.append({
            "date": cells[0],
            "advice": cells[1],
            "source": cells[2] if len(cells) > 2 else "",
            "state": cells[3],
            "result": cells[4] if len(cells) > 4 else "",
        })
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=14, help="超过多少天算悬太久（默认 14）")
    ap.add_argument("--today", default=None, help="按指定日期计算，默认今天")
    args = ap.parse_args()

    if not LEDGER.exists():
        print(f"没找到台账: {LEDGER}")
        return 0

    today = date.fromisoformat(args.today) if args.today else date.today()
    overdue, pending, other = [], [], []
    for row in parse_rows(LEDGER.read_text(encoding="utf-8")):
        if row["state"] not in OPEN_STATES:
            other.append(row)
            continue
        try:
            age = (today - date.fromisoformat(row["date"])).days
        except ValueError:
            print(f"⚠ 日期无法解析，已跳过: {row['date']} {row['advice']}")
            continue
        (overdue if age >= args.days else pending).append((age, row))

    if overdue:
        print(f"悬了 {args.days} 天以上的建议（按天数降序）:")
        for age, row in sorted(overdue, key=lambda item: -item[0]):
            print(f"  [{age} 天] {row['date']} {row['advice']}  ← {row['source']}")
    if pending:
        print(f"仍在观察期（< {args.days} 天）: {len(pending)} 条")
    print(f"已结案: {len(other)} 条")

    if overdue:
        print("\n复盘时挑一两条问一句就够，不必逐条追问。")
        return 1
    print("\n没有超期的待定建议。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
