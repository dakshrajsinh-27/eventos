#!/usr/bin/env bash
# Spins up a throwaway PostgreSQL 15+/16 cluster, applies the Supabase stub,
# all migrations, then runs the RLS + workflow test suite.
set -eo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DATA="$(mktemp -d)"
PORT="${PGPORT_TEST:-55432}"
RUNAS=""
if [ "$(id -u)" = "0" ]; then
  chown -R postgres "$DATA"; RUNAS="runuser -u postgres --"
fi
$RUNAS "$PGBIN/initdb" -D "$DATA" -A trust -U postgres >/dev/null
$RUNAS "$PGBIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/log" start >/dev/null
trap '$RUNAS "$PGBIN/pg_ctl" -D "$DATA" stop -m fast >/dev/null; rm -rf "$DATA"' EXIT
PSQL="psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c "create database ih_test" postgres
$PSQL -d ih_test -f "$ROOT/tests/db/supabase_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "applying $(basename "$f")"
  $PSQL -d ih_test -f "$f"
done
$PSQL -d ih_test -o /dev/null -f "$ROOT/tests/db/workflow_test.sql" 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE:  //'
echo "ALL DATABASE TESTS PASSED"
