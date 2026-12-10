#!/usr/bin/env bash
# Copie la logique pure des relances dans la fonction serveur (imports Deno avec extension .ts).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DST="$ROOT/supabase/functions/byk-notify"
for f in notify rhythm revision dates; do
  { echo "// Copie générée de src/domain/$f.ts par scripts/sync-edge.sh — ne pas modifier ici."; sed -E "s#from '\./([a-z]+)'#from './\1.ts'#" "$ROOT/src/domain/$f.ts"; } > "$DST/$f.ts"
done
echo "OK: $DST"
