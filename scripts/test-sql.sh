#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/with-pg.sh" bash -c "psql -q -v ON_ERROR_STOP=1 -f '$ROOT/tests/sql/sync_rules.sql' 2>&1 | grep -E 'OK:|ÉCHEC|ERROR' ; test \${PIPESTATUS[0]} -eq 0 && echo 'SQL tests: OK'"
