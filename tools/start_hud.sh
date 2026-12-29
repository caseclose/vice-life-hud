#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="$ROOT/hud/web"
RUNTIME_DIR="$ROOT/hud/.runtime"
PORT="${HUD_PORT:-8765}"

REBUILD=0
RESTART=0
BACKGROUND=0
NO_OPEN=0

while [ $# -gt 0 ]; do
  case "$1" in
    --rebuild) REBUILD=1 ;;
    --restart) RESTART=1 ;;
    --background|-bg) BACKGROUND=1 ;;
    --no-open) NO_OPEN=1 ;;
    --port)
      shift
      PORT="${1:?缺少端口号}"
      ;;
    *)
      echo "[hud] 未知参数: $1" >&2
      exit 2
      ;;
  esac
  shift
done

URL="http://127.0.0.1:${PORT}"

# 1. 自动判断是否需要构建前端（首次构建 / 源码比 dist 新 / 显式 --rebuild）
NEED_BUILD=0
if [ "$REBUILD" -eq 1 ] || [ ! -f "$WEB_DIR/dist/index.html" ]; then
  NEED_BUILD=1
elif [ -n "$(find "$WEB_DIR/src" "$WEB_DIR/index.html" "$WEB_DIR/package.json" -newer "$WEB_DIR/dist/index.html" -print -quit 2>/dev/null || true)" ]; then
  NEED_BUILD=1
fi

if [ "$NEED_BUILD" -eq 1 ]; then
  echo "[hud] 正在构建 VICE LIFE HUD 前端..."
  if [ ! -d "$WEB_DIR/node_modules" ]; then
    (cd "$WEB_DIR" && npm install)
  fi
  (cd "$WEB_DIR" && npm run build)
fi

open_url_in_browser() {
  local target="$1"
  if command -v open >/dev/null 2>&1; then
    open "$target"
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$target" >/dev/null 2>&1 &
  fi
}

find_port_pids() {
  local p="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -tiTCP:"$p" -sTCP:LISTEN 2>/dev/null || true
  elif command -v ss >/dev/null 2>&1; then
    ss -tlnp "sport = :$p" 2>/dev/null | grep -oE 'pid=[0-9]+' | cut -d= -f2 | sort -u || true
  elif command -v fuser >/dev/null 2>&1; then
    fuser "$p"/tcp 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+$' || true
  fi
}

# 2. 检查端口是否已有运行中的 HUD 实例
EXISTING_PIDS="$(find_port_pids "$PORT")"
if [ -n "$EXISTING_PIDS" ]; then
  if [ "$RESTART" -eq 1 ] || [ "$NEED_BUILD" -eq 1 ]; then
    echo "[hud] 正在平滑重启端口 ${PORT} 上的旧实例 (${EXISTING_PIDS//$'\n'/, })..."
    echo "$EXISTING_PIDS" | xargs kill 2>/dev/null || true
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      if [ -z "$(find_port_pids "$PORT")" ]; then
        break
      fi
      sleep 0.2
    done
  else
    echo "[hud] VICE LIFE HUD 已在 ${URL} 运行中（无需重复启动；加 --restart 可强制重启）。"
    if [ "$NO_OPEN" -eq 0 ]; then
      open_url_in_browser "$URL"
    fi
    exit 0
  fi
fi

# 3. 启动服务（后台模式供 AI Agent / 快捷口令调用，前台模式供终端直跑）
if [ "$BACKGROUND" -eq 1 ]; then
  mkdir -p "$RUNTIME_DIR"
  LOG_FILE="$RUNTIME_DIR/server.log"
  NEW_PID="$(python3 - "$ROOT/hud/run.py" "$PORT" "$LOG_FILE" <<'PY'
import subprocess, sys
script, port, log_file = sys.argv[1:4]
with open(log_file, "ab", buffering=0) as log:
    p = subprocess.Popen(
        [sys.executable, script, "--port", port, "--no-open"],
        stdin=subprocess.DEVNULL,
        stdout=log,
        stderr=log,
        start_new_session=True,
        close_fds=True,
    )
print(p.pid)
PY
)"
  printf '%s\n' "$NEW_PID" > "$RUNTIME_DIR/server-${PORT}.pid"
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -sS -o /dev/null -f "${URL}/api/state" 2>/dev/null; then
      echo "[hud] 已在后台启动 (PID ${NEW_PID}) → ${URL}"
      if [ "$NO_OPEN" -eq 0 ]; then
        open_url_in_browser "$URL"
      fi
      exit 0
    fi
    sleep 0.25
  done
  echo "[hud] 启动超时，请查看日志: ${LOG_FILE}" >&2
  exit 1
fi

EXTRA_ARGS=()
if [ "$NO_OPEN" -eq 1 ]; then
  EXTRA_ARGS+=(--no-open)
fi
exec python3 "$ROOT/hud/run.py" --port "$PORT" "${EXTRA_ARGS[@]}"
