#!/usr/bin/env python3
"""Generate desktop tray assets (icon.png + multi-size Windows icon.ico)
from hud/web/public/icon-512.png.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from PIL import Image

DESKTOP_DIR = Path(__file__).resolve().parent.parent
ROOT = DESKTOP_DIR.parent.parent
SRC_PNG = ROOT / "hud" / "web" / "public" / "icon-512.png"
ASSETS_DIR = DESKTOP_DIR / "assets"


def main() -> int:
    if not SRC_PNG.is_file():
        print(f"Missing source icon: {SRC_PNG}", file=sys.stderr)
        return 1
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    out_png = ASSETS_DIR / "icon.png"
    out_ico = ASSETS_DIR / "icon.ico"
    shutil.copy2(SRC_PNG, out_png)

    img = Image.open(SRC_PNG).convert("RGBA")
    img.save(
        out_ico,
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"Generated {out_png} and {out_ico}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
