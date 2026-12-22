#!/bin/bash
# Runs the remaining phase 2 sweeps one at a time. Stops on the first run without a SUMMARY line or with a sign-in/504 failure.
cd "$(dirname "$0")/../.."
W=../docs/qa-staging-2026-12-21/run/walk
run() { slug=$1; role=$2; tag=$3; pages=$4
  echo "$(date +%T) start $slug $tag $pages"
  node scripts/staging-qa/p2-sweep.cjs $slug $role $tag $pages
  d=$W/$slug-$tag${pages:+-part}
  if ! grep -q '^SUMMARY' $d/stdout.log || grep -qE '504|enumerated 0 ' $d/stdout.log; then echo "ABORT $slug $tag"; grep -E '504|enumerated 0 |Error' $d/stdout.log | head -5; exit 1; fi
}
# Reduced set (owner, 2026-12-22): each role swept once, not per school and campus.
run roshan accountant roshan-acct1
run roshan admin roshan-admin1 ad-guides,ad-attendance,ad-timetable,ad-syllabus,ad-promotion,ad-alumni,settings
run roshan parent roshan-fam1
run alhira superadmin SA
run roshan teacher roshan-teacher1 t-promotion
run roshan group roshan-owner gp-alumni
echo CHAIN DONE
