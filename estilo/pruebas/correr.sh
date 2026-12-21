#!/bin/sh
# Pruebas del lado Node de CabinaEdits: se empaquetan con esbuild y se corren con node --test.
# Sin argumentos corre todas; con nombres (p. ej. `correr.sh publicacion hashtags`) solo esas, para repartirlas en paralelo.
cd "$(dirname "$0")/.." || exit 1
OUT="${TMPDIR:-/tmp}/cabinaedits-tests"; mkdir -p "$OUT"
if [ $# -eq 0 ]; then set -- $(for t in pruebas/*.test.ts; do basename "$t" .test.ts; done); fi
LISTA=""
for n in "$@"; do
  npx esbuild "pruebas/$n.test.ts" --bundle --platform=node --format=cjs --outfile="$OUT/$n.test.cjs" --log-level=error || exit 1
  LISTA="$LISTA $OUT/$n.test.cjs"
done
node --test $LISTA
