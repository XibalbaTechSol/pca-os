#!/usr/bin/env bash
# Verification harness for Nurse Rachel Nord mockups.
# Usage: ./prototypes/check.sh <file.html> [--requires "tokA,tokB"] [--app NAME]
# Exit 0 = pass. Non-zero = first failing assertion printed.
set -u

FILE="${1:-}"; shift || true
REQUIRES=""
APP=""
while [ $# -gt 0 ]; do
  case "$1" in
    --requires) REQUIRES="${2:-}"; shift 2;;
    --app) APP="${2:-}"; shift 2;;
    *) echo "check: unknown arg '$1'"; exit 2;;
  esac
done

if [ -z "$FILE" ] || [ ! -f "$FILE" ]; then
  echo "FAIL: file not found: '$FILE'"; exit 1
fi

# Forbidden: residual Stitch stack must not appear in a rebuilt Nord screen.
FORBIDDEN=(
  "cdn.tailwindcss.com"
  "tailwind.config"
  "Material+Symbols"
  "material-symbols-outlined"
  "#0D9488" "#0F766E" "#00685f"
)
for pat in "${FORBIDDEN[@]}"; do
  if grep -qiF "$pat" "$FILE"; then
    echo "FAIL [$FILE]: forbidden Stitch pattern present: '$pat'"; exit 1
  fi
done

# Required tokens (comma-separated) must each appear.
if [ -n "$REQUIRES" ]; then
  IFS=',' read -ra TOKS <<< "$REQUIRES"
  for t in "${TOKS[@]}"; do
    [ -z "$t" ] && continue
    if ! grep -qF "$t" "$FILE"; then
      echo "FAIL [$FILE]: required token missing: '$t'"; exit 1
    fi
  done
fi

echo "PASS [$FILE]${APP:+ ($APP)}"
exit 0
