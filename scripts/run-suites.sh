#!/bin/sh
# Runs the GPU regression suites in sequence and prints one line per suite.
# Needs the test server: npm run build, then npx wrangler pages dev dist --port 8799
# Usage: sh scripts/run-suites.sh
BASE=${BASE:-http://localhost:8799}
PRELOAD="--import ./scripts/_gh-mock.mjs"
[ "$(uname)" = Linux ] && PRELOAD="--import ./scripts/_linux-browser.mjs $PRELOAD"
mkdir -p scripts/shots/suites
failed=0
for s in verify-v3 verify-room-interactions verify-held-objects verify-reduced-hands verify-hand-support verify-phone-grip verify-after-hours verify-deeplinks verify-tour verify-os-apps verify-focuslock-app verify-after-hours-audio verify-touch-look verify-back verify-basket verify-expense verify-blackout verify-mobile verify-recruiter verify-seo; do
  log=scripts/shots/suites/$s.log
  GPU=1 BASE=$BASE NODE_OPTIONS="$PRELOAD" timeout 900 node scripts/$s.mjs > $log 2>&1
  code=$?
  [ $code -eq 0 ] || failed=1
  echo "$s exit=$code pass=$(grep -ci '^ *PASS\|passed\|^ *ok \|✓' $log) fail=$(grep -c '^ *FAIL\|✗\|AssertionError' $log)"
done
exit $failed
