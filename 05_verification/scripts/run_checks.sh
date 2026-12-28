#!/usr/bin/env bash
# Reproduce every number in 05_verification/verification_log.md from the repository root.
# Needs: Node >= 20 with npm, a Chromium-based browser (Chrome or Edge; override with CHROME_PATH), bash.
# Writes 05_verification/check_output.txt, the capture JSONs and screenshots, the storyboard sheet, the demo and the mockups.
set -u
cd "$(dirname "$0")/../.." || exit 1
OUT=05_verification/check_output.txt
CAP=05_verification/capture
{
  echo "# Verification run — $(date -u +%Y-%m-%dT%H:%M:%SZ) — $(uname -s), Node $(node -v), npm $(npm -v)"
  echo
  echo "## 1. Scene files: size budget, stroke coverage, token colours, safe area"
  (cd 03_reference && npm run check 2>&1 | grep -vE "^$|^>")
  echo
  echo "## 2. npm ci, unit tests, typecheck, build"
  (cd 03_reference && npm ci --no-audit --no-fund 2>&1 | grep -E "added|removed|up to date" | tail -1)
  echo "\$ npm test"
  (cd 03_reference && npm test 2>&1 | grep -E "^(✔|✖|ℹ)")
  echo "\$ npm run typecheck"
  (cd 03_reference && npm run typecheck >/dev/null 2>&1 && echo "typecheck: ok" || echo "typecheck: FAILED")
  echo "\$ npm run build"
  (cd 03_reference && npm run build 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "dist/|built|error")
  echo
  echo "## 3. Functional checks in headless Chromium (05_verification/scripts/checks.mjs)"
  node 05_verification/scripts/checks.mjs 03_reference/dist $CAP/checks.json
  echo
  echo "## 4. Frame rate while scrolling (05_verification/scripts/measure.mjs)"
  node 05_verification/scripts/measure.mjs 03_reference/dist $CAP/fps.json
  echo
  echo "## 5. LCP, network log, screenshots at ten scroll positions (05_verification/scripts/capture.mjs)"
  node 05_verification/scripts/capture.mjs 03_reference/dist $CAP 1440 900
  node 05_verification/scripts/capture.mjs 03_reference/dist $CAP 1440 900 --reduced
  node 05_verification/scripts/capture.mjs 03_reference/dist $CAP 1440 900 --frame=square
  echo
  echo "## 6. Still images: standalone scenes, storyboard sheet, demo animation, concept / layout boards"
  node 05_verification/scripts/render_scenes.mjs
  node 05_verification/scripts/storyboard_sheet.mjs 03_reference/dist $CAP 05_verification/screenshots/storyboard_12_beats.png
  node 05_verification/scripts/demo_apng.mjs 03_reference/dist 05_verification/demo/demo_scene1_replay.png 0 600 375 90
  node 02_inputs/mockups/make_mockups.mjs
  echo
  echo "## 7. dist/ shipped with the repository"
  (cd 03_reference && find dist -type f | sort | xargs sha256sum)
} > "$OUT" 2>&1
echo "written to $OUT"
