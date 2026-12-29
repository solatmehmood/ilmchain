#!/usr/bin/env bash
# Super Admin runners against an isolated copy (no .env but localdb). Email stubbed. Usage: run-copy.sh <copy> <file...>
set -uo pipefail
D=$(cd "$(dirname "$0")" && pwd); WEB=$(cd "$D/../../.." && pwd); COPY=$1; shift
[ "$(ls -a "$COPY" | grep -c '^\.env\.local$')" = 0 ] || { echo "copy holds .env.local, stopping"; exit 1; }
[ -z "$(ss -ltn | grep ':3012 ')" ] || { echo "Port 3012 is busy."; exit 1; }
set -a; . "$WEB/.env.localdb.local"; set +a
case "$NEXT_PUBLIC_SUPABASE_URL" in http://127.0.0.1:*) ;; *) echo "Not a local database, stopping."; exit 1;; esac
export NEXT_PUBLIC_BACKEND=supabase BREVO_API_KEY=fake-stub RESEND_API_KEY= GEMINI_API_KEY= NEXT_PUBLIC_APP_URL=http://localhost:3012 NEXT_DIST_DIR=.next-sa CRON_SECRET=s3cret
rsync -a --delete "$WEB/src/" "$COPY/src/"
(cd "$COPY" && NODE_ENV=production npx next build > "$SA_OUT/build.log" 2>&1) || { tail -20 "$SA_OUT/build.log"; exit 1; }
cd "$COPY"; NODE_OPTIONS="--require $D/stub.cjs" npx next start -p 3012 > "$SA_OUT/server.log" 2>&1 &
sleep 9; SRV=$(ss -ltnp | grep ':3012 ' | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2)
trap '[ -n "${SRV:-}" ] && kill $SRV 2>/dev/null' EXIT
cd "$WEB"
for f in "$@"; do timeout 900 node "$D/$f.cjs" > "$SA_OUT/$f.log" 2>&1; echo "$f exit $?"; grep -E '^(FAIL|STEP|PROBE)|cleanup left' "$SA_OUT/$f.log" | cut -c1-300; echo "$f: $(grep -c '^PASS' "$SA_OUT/$f.log") pass $(grep -c '^FAIL' "$SA_OUT/$f.log") fail"; done
