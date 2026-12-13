#!/usr/bin/env bash
# Canonical online Chromium kiosk for the hosted prayer board.
# House kits use user `pi` — paths are hardcoded to /home/pi (no $HOME).
# Safe under desktop .desktop + labwc (flock). Install via curl (see PI-SETUP.md).
set -euo pipefail

URL="${PRAYER_KIOSK_URL:-https://home-prayer-times-display.vercel.app/}"
CONFIG_DIR="/home/pi/.config/prayer-times-kiosk-online"
PROFILE_DIR="$CONFIG_DIR/chromium"
LOCK_FILE="$CONFIG_DIR/kiosk.lock"
LOG_FILE="/home/pi/prayer-times-kiosk.log"

mkdir -p "$CONFIG_DIR" "$PROFILE_DIR"

# Only one kiosk loop (.desktop + labwc can both fire).
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "$(date -Iseconds) kiosk already running" >>"$LOG_FILE"
  exit 0
fi

find_chromium() {
  local candidate
  for candidate in chromium chromium-browser google-chrome; do
    if command -v "$candidate" >/dev/null 2>&1; then
      command -v "$candidate"
      return 0
    fi
  done
  return 1
}

ensure_graphical_env() {
  local uid runtime
  uid="$(id -u)"
  runtime="${XDG_RUNTIME_DIR:-/run/user/$uid}"
  export XDG_RUNTIME_DIR="$runtime"

  if [[ -n "${WAYLAND_DISPLAY:-}" || -n "${DISPLAY:-}" ]]; then
    return 0
  fi

  local i wayland_sock
  for i in $(seq 1 90); do
    for wayland_sock in "$runtime"/wayland-0 "$runtime"/wayland-1; do
      if [[ -S "$wayland_sock" ]]; then
        export WAYLAND_DISPLAY="$(basename "$wayland_sock")"
        export XDG_SESSION_TYPE=wayland
        return 0
      fi
    done
    if [[ -S /tmp/.X11-unix/X0 ]]; then
      export DISPLAY=:0
      export XAUTHORITY="${XAUTHORITY:-/home/pi/.Xauthority}"
      export XDG_SESSION_TYPE=x11
      return 0
    fi
    sleep 1
  done

  echo "$(date -Iseconds) no DISPLAY/WAYLAND — is Desktop Autologin on?" | tee -a "$LOG_FILE" >&2
  exit 1
}

CHROMIUM="$(find_chromium || true)"
if [[ -z "$CHROMIUM" ]]; then
  echo "Chromium not found. Install: sudo apt install -y chromium" | tee -a "$LOG_FILE" >&2
  exit 1
fi

ensure_graphical_env

# Stale locks after crash / hard power-off
rm -f "$PROFILE_DIR/Singleton"* 2>/dev/null || true

OZONE_ARGS=(--ozone-platform-hint=auto)
if [[ -n "${DISPLAY:-}" && -z "${WAYLAND_DISPLAY:-}" ]]; then
  # X11 session: force X11 — auto/wayland on Pi often crash-loops (site flash).
  OZONE_ARGS=(--ozone-platform=x11)
elif [[ -n "${WAYLAND_DISPLAY:-}" ]]; then
  OZONE_ARGS=(--ozone-platform=wayland)
fi

if command -v xset >/dev/null 2>&1; then
  xset s off 2>/dev/null || true
  xset s noblank 2>/dev/null || true
  xset -dpms 2>/dev/null || true
fi

echo "$(date -Iseconds) opening $URL ($CHROMIUM ${OZONE_ARGS[*]})" | tee -a "$LOG_FILE"

# IMPORTANT:
# - --kiosk and "$URL" must be separate args — never --kiosk="$URL" (opens Google NTP).
# - --disable-gpu — white/blank GPU crashes on Bookworm/Trixie.
# - --disable-dev-shm-usage — crash when /dev/shm is small (loads site, dies, restarts = flash).
while true; do
  echo "$(date -Iseconds) starting Chromium" >>"$LOG_FILE"
  "$CHROMIUM" \
    --kiosk \
    --app="$URL" \
    --user-data-dir="$PROFILE_DIR" \
    --no-first-run \
    --no-default-browser-check \
    --disable-session-crashed-bubble \
    --disable-infobars \
    --disable-translate \
    --disable-gpu \
    --disable-dev-shm-usage \
    --overscroll-history-navigation=0 \
    --autoplay-policy=no-user-gesture-required \
    "${OZONE_ARGS[@]}" \
    "$URL" >>"$LOG_FILE" 2>&1 || true
  echo "$(date -Iseconds) Chromium exited; restarting in 5s" >>"$LOG_FILE"
  sleep 5
done
