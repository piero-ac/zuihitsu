#!/usr/bin/env bash
# Creates or refreshes grading/.venv (pip + venv; uv isn't required).
# Reinstalls only when the requirements files change.
set -euo pipefail
cd "$(dirname "$0")/../grading"

PYTHON="${PYTHON:-python3}"
stamp=".venv.stamp"
want="$(cat requirements.txt requirements-dev.txt | shasum | cut -d' ' -f1)"

if [[ ! -x .venv/bin/python ]]; then
  "$PYTHON" -m venv .venv
fi
if [[ "$(cat "$stamp" 2>/dev/null)" != "$want" ]]; then
  .venv/bin/pip install --quiet --disable-pip-version-check -r requirements-dev.txt
  echo "$want" > "$stamp"
fi
