#!/usr/bin/env bash
# Launch Edge with the built JobPilot Pro extension and CDP on port 9224.
# Console logs (including the extension ID + SW startup) are written to the
# path that tests/integration.mjs and tests/ai-backend.mjs expect.
set -u

EDGE="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
EXT_DIR="C:/Users/amitk/jobpilot-pro/apps/extension/dist"
LOG="C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-final.log"
PROFILE="C:/Users/amitk/AppData/Local/Temp/jobpilot-edge-profile-cdp5"
FIXTURE_URL="http://127.0.0.1:8765/blank.html"

if [ ! -f "$EDGE" ]; then echo "Edge not found: $EDGE" >&2; exit 1; fi
if [ ! -f "$EXT_DIR/manifest.json" ]; then echo "Extension build missing: $EXT_DIR" >&2; exit 1; fi

rm -f "$LOG"
mkdir -p "$PROFILE"

echo "Launching Edge CDP on 9224 with extension: $EXT_DIR"
"$EDGE" \
  --remote-debugging-port=9224 \
  --user-data-dir="$PROFILE" \
  --load-extension="$EXT_DIR" \
  --no-first-run \
  --no-default-browser-check \
  --disable-extensions-except="$EXT_DIR" \
  --enable-logging=stderr --v=0 \
  --log-level=0 \
  "$FIXTURE_URL" \
  > "$LOG" 2>&1
