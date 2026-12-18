#!/usr/bin/env bash
# Regression: two overlapping transactions must not double-book a teacher (advisory lock in enforce_timetable_slot).
# Local Docker DB only. Creates a throwaway school (slug race-sch) and deletes it again.
#   bash web/scripts/sql/schedule_race_check.sh
set -u
D="$(cd "$(dirname "$0")" && pwd)"; C=${DB_CONTAINER:-supabase_db_ilmchain}
psqlc() { docker exec -i "$C" psql -U postgres "$@"; }
cleanup() { psqlc -qc "delete from public.schools where id='aaaaaaaa-0000-0000-0000-000000000001'" >/dev/null 2>&1; }
trap cleanup EXIT; cleanup
psqlc -q < "$D/schedule_race_setup.sql" >/dev/null || { echo "FAIL setup"; exit 2; }
psqlc -q < "$D/schedule_race_a.sql" >/dev/null 2>&1 &   # holds its insert open for 3 s, then commits
OUT=$(psqlc < "$D/schedule_race_b.sql" 2>&1); wait
N=$(psqlc -tAc "select count(*) from public.timetable_slots where period_id='aaaaaaaa-0000-0000-0000-0000000000e1' and day=1")
if [ "$N" = "1" ] && echo "$OUT" | grep -q teacher_clash; then echo "PASS  overlapping transactions cannot double-book a teacher"; else echo "FAIL  slots in the cell: $N; second session said: $OUT"; exit 1; fi
