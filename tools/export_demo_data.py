#!/usr/bin/env python3
"""Export sanitized demo HUD state + Markdown docs into a single static JSON bundle.

Used to build the GitHub Pages interactive sandbox (`/demo/`) with zero backend required.
Usage:
  python3 tools/export_demo_data.py --out hud/web/public/demo-bundle.json
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hud.server.engine import compute_hud_state
from hud.server.parsers import safe_read_doc

DOC_DIRS = ("journal", "decisions", "thoughts", "growth", "values", "work")


def collect_docs(root: Path) -> dict:
    docs = {}
    for folder in DOC_DIRS:
        base = root / folder
        if not base.is_dir():
            continue
        for p in sorted(base.rglob("*.md")):
            rel = p.relative_to(root).as_posix()
            doc = safe_read_doc(root, rel)
            if doc:
                docs[rel] = doc
    for top in ("README.md", "AGENTS.md"):
        doc = safe_read_doc(root, top)
        if doc:
            docs[top] = doc
    return docs


def main() -> None:
    ap = argparse.ArgumentParser(description="Export static demo bundle for GitHub Pages sandbox")
    ap.add_argument(
        "--out",
        default=str(ROOT / "hud" / "web" / "public" / "demo-bundle.json"),
        help="Output JSON path",
    )
    args = ap.parse_args()

    state = compute_hud_state(ROOT)
    docs = collect_docs(ROOT)

    bundle = {
        "demo": True,
        "state": state,
        "docs": docs,
    }
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bundle, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Exported demo bundle -> {out_path} ({len(docs)} docs, {out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
