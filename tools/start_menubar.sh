#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Ensure local HUD frontend & backend are up (without popping a browser tab)
"$ROOT/tools/start_hud.sh" --background --no-open

# Build (if needed) and launch the native macOS menu bar app
exec "$ROOT/hud/macos/build_app.sh" --launch "$@"
