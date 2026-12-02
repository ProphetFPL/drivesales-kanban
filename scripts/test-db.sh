#!/usr/bin/env bash
# Applies all migrations to a throwaway database on a plain PostgreSQL server
# (using stand-ins for Supabase's auth/storage/realtime schemas) and runs the
# permission test suite. Usage: PGURL=postgres://user@host/postgres scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ADMIN_URL="${PGURL:-postgres://postgres@localhost:5432/postgres}"
DB="kanban_test_$$"
psql "$ADMIN_URL" -qc "create database $DB" >/dev/null
trap 'psql "$ADMIN_URL" -qc "drop database if exists $DB with (force)" >/dev/null' EXIT
DB_URL="${ADMIN_URL%/*}/$DB"
PGOPTIONS="-c client_min_messages=warning" psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/local-stubs/supabase_stubs.sql
for f in supabase/migrations/*.sql; do
  psql "$DB_URL" -q -v ON_ERROR_STOP=1 -f "$f"
done
psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql 2>&1 | grep -E "ok -|FAIL|ERROR|PASSED|psql:" | sed 's/^psql:[^ ]* //'
