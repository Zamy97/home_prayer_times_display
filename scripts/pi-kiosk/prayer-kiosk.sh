#!/usr/bin/env bash
# Online Chromium kiosk → hosted prayer board.
# House kits: user `pi`, paths hardcoded to /home/pi (no $HOME).
# Install via curl — see PI-SETUP.md Part B.
set -euo pipefail

URL="https://home-prayer-times-display.vercel.app/"
CONFIG_DIR="/home/pi/.config/prayer-times-kiosk-online"
PROFILE_DIR="$CONFIG_DIR/chromium"
LOCK_FILE="$CONFIG_DIR/kiosk.lock"
LOG_FILE="/home/pi/prayer-times-kiosk.log"

mkdir -p "$CONFIG_DIR" "$PROFILE_DIR"

# .desktop + labwc can both start this — only one loop may run.
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

if command -v chromium >/dev/null 2>&1; then
  CHROMIUM=chromium
elif command -v chromium-browser >/dev/null 2>&1; then
  CHROMIUM=chromium-browser
else
  echo "Chromium not installed. Finish PI-SETUP A5 first: sudo apt install -y chromium" | tee -a "$LOG_FILE" >&2
  exit 1
fi

rm -f "$PROFILE_DIR/Singleton"* 2>/dev/null || true

# --kiosk and "$URL" must be separate args — never --kiosk="$URL" (opens Google New Tab).
while true; do
  "$CHROMIUM" \
    --kiosk \
    --app="$URL" \
    --user-data-dir="$PROFILE_DIR" \
    --no-first-run \
    --no-default-browser-check \
    --disable-session-crashed-bubble \
    --disable-infobars \
    --disable-translate \
    --autoplay-policy=no-user-gesture-required \
    "$URL" >>"$LOG_FILE" 2>&1 || true
  sleep 3
done
