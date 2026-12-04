#!/usr/bin/env bash
set -euo pipefail
echo "Edge launcher retired: JobPilot acceptance tests are Google Chrome-only." >&2
exec "$(dirname "${BASH_SOURCE[0]}")/launch_chrome_cdp.sh" "$@"
