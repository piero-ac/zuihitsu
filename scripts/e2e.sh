#!/usr/bin/env bash
# Runs the full E2E suite from a clean checkout:
#   installs dependencies, installs the Playwright browser, starts the test
#   stack (Postgres + Mailpit) in Docker, then runs Playwright, which resets
#   and migrates the test database and starts the web app itself.
# Extra arguments are passed to `playwright test` (e.g. a file or --headed).
set -euo pipefail
cd "$(dirname "$0")/.."

pnpm install --frozen-lockfile
pnpm --filter e2e exec playwright install chromium
docker compose up -d --wait
pnpm --filter e2e exec playwright test "$@"
