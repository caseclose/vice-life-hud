#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
RUNTIME_DIR="$ROOT/hud/.runtime"
APP_NAME="VICE LIFE HUD"
APP_BUNDLE="$RUNTIME_DIR/${APP_NAME}.app"
INSTALL_APP="/Applications/${APP_NAME}.app"

DO_INSTALL=0
DO_LAUNCH=0
FORCE_REBUILD=0

while [ $# -gt 0 ]; do
  case "$1" in
    --install) DO_INSTALL=1 ;;
    --launch) DO_LAUNCH=1 ;;
    --rebuild) FORCE_REBUILD=1 ;;
    *)
      echo "[menubar] 未知参数: $1" >&2
      exit 2
      ;;
  esac
  shift
done

if [ "$(uname -s)" != "Darwin" ]; then
  echo "[menubar] 仅支持 macOS。" >&2
  exit 1
fi

if ! command -v swiftc >/dev/null 2>&1; then
  echo "[menubar] 未检测到 swiftc，请先运行: xcode-select --install" >&2
  exit 1
fi

mkdir -p "$RUNTIME_DIR"
BIN_PATH="$APP_BUNDLE/Contents/MacOS/ViceLifeMenuBar"
SRC_PATH="$SCRIPT_DIR/ViceLifeMenuBar.swift"
ICON_GEN="$SCRIPT_DIR/generate_icon.swift"

NEED_COMPILE=0
if [ "$FORCE_REBUILD" -eq 1 ] || [ ! -x "$BIN_PATH" ] || [ "$SRC_PATH" -nt "$BIN_PATH" ]; then
  NEED_COMPILE=1
fi

if [ "$NEED_COMPILE" -eq 1 ]; then
  echo "[menubar] 正在编译原生 macOS 状态栏应用 (${APP_NAME}.app)..."
  rm -rf "$APP_BUNDLE"
  mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"

  # 1. Compile native AppKit + WKWebView menu bar binary
  swiftc -swift-version 5 -O \
    -framework Cocoa \
    -framework WebKit \
    "$SRC_PATH" \
    -o "$BIN_PATH"

  # 2. Generate crisp Vice Neon .icns app icon
  ICONSET_DIR="$RUNTIME_DIR/AppIcon.iconset"
  rm -rf "$ICONSET_DIR"
  swift "$ICON_GEN" "$ICONSET_DIR"
  if command -v iconutil >/dev/null 2>&1; then
    iconutil -c icns "$ICONSET_DIR" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
  fi
  rm -rf "$ICONSET_DIR"

  # 3. Write Info.plist (LSUIElement = true -> pure menu bar utility, zero Dock clutter)
  cat > "$APP_BUNDLE/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>com.vicelifehud.menubar</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleExecutable</key>
  <string>ViceLifeMenuBar</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key>
    <true/>
  </dict>
  <key>HUDRepoRoot</key>
  <string>${ROOT}</string>
</dict>
</plist>
PLIST

  # 4. Ad-hoc codesign so macOS runs cleanly without Gatekeeper quarantine issues
  if command -v codesign >/dev/null 2>&1; then
    codesign --force --deep --sign - "$APP_BUNDLE" >/dev/null 2>&1 || true
  fi
  echo "[menubar] 构建完成 → $APP_BUNDLE"
else
  echo "[menubar] 已是最新原生构建 → $APP_BUNDLE"
fi

TARGET_APP="$APP_BUNDLE"

if [ "$DO_INSTALL" -eq 1 ]; then
  echo "[menubar] 正在安装到 ${INSTALL_APP}..."
  pkill -x "ViceLifeMenuBar" 2>/dev/null || true
  sleep 0.2
  rm -rf "$INSTALL_APP"
  cp -R "$APP_BUNDLE" "$INSTALL_APP"
  if command -v codesign >/dev/null 2>&1; then
    codesign --force --deep --sign - "$INSTALL_APP" >/dev/null 2>&1 || true
  fi
  TARGET_APP="$INSTALL_APP"
  echo "[menubar] 已安装到 ${INSTALL_APP}（可在 Spotlight 搜 VICE LIFE HUD 或在设置中勾选开机自启）"
fi

if [ "$DO_LAUNCH" -eq 1 ]; then
  pkill -x "ViceLifeMenuBar" 2>/dev/null || true
  sleep 0.2
  open -a "$TARGET_APP"
  echo "[menubar] 已启动状态栏看板 → 请查看 Mac 顶部菜单栏图标！"
fi
