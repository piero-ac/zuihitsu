#!/usr/bin/env bash
# Runs both unit test suites: the web app's (Vitest) and the grading service's (pytest).
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm install --frozen-lockfile
./scripts/grading-venv.sh
pnpm --filter web test
(cd grading && .venv/bin/pytest -q)
