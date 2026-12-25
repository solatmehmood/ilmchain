#!/usr/bin/env bash
# Super Admin cases on the LOCAL database only. Email is stubbed. Usage: run.sh smoke | full
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); WEB=$(cd "$D/../../.." && pwd); cd "$WEB"
export SA_OUT=$(mktemp -d)
set -a; . ./.env.localdb.local; set +a
export NEXT_PUBLIC_BACKEND=supabase BREVO_API_KEY=fake-stub RESEND_API_KEY= NEXT_PUBLIC_APP_URL=http://localhost:3012 NEXT_DIST_DIR=.next-check CRON_SECRET=s3cret
case "$NEXT_PUBLIC_SUPABASE_URL" in http://127.0.0.1:*) ;; *) echo "Not a local database, stopping."; exit 1;; esac
[ -z "$(ss -ltn | grep ':3012 ')" ] || { echo "Port 3012 is busy."; exit 1; }
cp tsconfig.json next-env.d.ts "$SA_OUT"/
sed -i '/"\.next\(-test\)\?\/types/d' tsconfig.json
trap 'cp "$SA_OUT"/tsconfig.json "$SA_OUT"/next-env.d.ts "$WEB"/; [ -n "${SRV:-}" ] && kill $SRV 2>/dev/null; rm -rf "$WEB"/.next-check' EXIT
NODE_ENV=production npx next build > "$SA_OUT"/build.log 2>&1 || { tail -20 "$SA_OUT"/build.log; exit 1; }
NODE_OPTIONS="--require $D/stub.cjs" npx next start -p 3012 > "$SA_OUT"/server.log 2>&1 &
sleep 9; SRV=$(ss -ltnp | grep ':3012 ' | grep -oE 'pid=[0-9]+' | cut -d= -f2)
files="run run2"; [ "${1:-smoke}" = full ] && files="run run2 run3 emails extra"
for f in $files; do timeout 560 node "$D/$f.cjs" > "$SA_OUT/$f.log" 2>&1 || true; done
cat "$SA_OUT"/{run,run2,run3,emails,extra}.log 2>/dev/null | grep -E '^(FAIL|STEP|PROBE)|cleanup left' || true
echo "passed: $(cat "$SA_OUT"/*.log | grep -c '^PASS')  failed: $(cat "$SA_OUT"/*.log | grep -c '^FAIL')  logs: $SA_OUT"
