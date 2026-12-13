#!/usr/bin/env bash
# Thin wrapper — canonical logic lives in prayer-kiosk.sh (same folder).
set -euo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/prayer-kiosk.sh" "$@"
