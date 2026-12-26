#!/usr/bin/env bash
# Rebuild and restart the 3012 test copy (production build, local DB, no email). Usage: rebuild.sh <webcopy dir>
set -e
COPY="$1"; WEB="$(cd "$(dirname "$0")/../../.." && pwd)"
pid=$(ss -ltnp | grep ':3012 ' | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)
[ -n "$pid" ] && [ "$(readlink /proc/$pid/cwd)" = "$COPY" ] && kill "$pid" && sleep 1
rsync -a --delete "$WEB/src/" "$COPY/src/"
cd "$COPY"; set -a; . "$WEB/.env.localdb.local"; set +a
export RESEND_API_KEY= NEXT_PUBLIC_BACKEND=supabase NEXT_PUBLIC_APP_URL=http://127.0.0.1:3012 NEXT_DIST_DIR=.next-ad2
NODE_ENV=production npx next build > ../build.log 2>&1 || { tail -20 ../build.log; exit 1; }
setsid nohup npx next start -H 127.0.0.1 -p 3012 > ../start.log 2>&1 < /dev/null &
for i in $(seq 30); do curl -s -o /dev/null http://127.0.0.1:3012/login && break; sleep 1; done
echo rebuilt
