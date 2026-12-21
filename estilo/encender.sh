#!/bin/sh
# Enciende CabinaEdits (portal en 127.0.0.1:5173) y el planificador de publicación si no están corriendo. Idempotente.
#   npm run encender              arranca lo que falte
#   npm run encender -- --estado  dice qué está corriendo
#   npm run encender -- --apagar  detiene SOLO lo que este script arrancó (por su pid guardado)
cd "$(dirname "$0")" || exit 1
mkdir -p .logs
PORTAL="vite --host 127.0.0.1 --port 5173"
PLANI="node .planificador.cjs"

corriendo() { pgrep -f "$1" > /dev/null 2>&1; }
arrancar() { # nombre patron comando...
  nombre=$1; patron=$2; shift 2
  if corriendo "$patron"; then echo "✓ $nombre ya está corriendo"; return; fi
  nohup "$@" > ".logs/$nombre.log" 2>&1 &
  echo $! > ".logs/$nombre.pid"
  echo "▶ $nombre arrancado (pid $!, log en estilo/.logs/$nombre.log)"
}

case "${1:-}" in
  --estado)
    corriendo "$PORTAL" && echo "✓ portal corriendo → http://127.0.0.1:5173/" || echo "· portal apagado"
    corriendo "$PLANI" && echo "✓ planificador corriendo" || echo "· planificador apagado"
    exit 0 ;;
  --apagar)
    for n in portal planificador; do
      if [ -f ".logs/$n.pid" ]; then
        pid=$(cat ".logs/$n.pid")
        if kill -0 "$pid" 2> /dev/null; then pkill -P "$pid" 2> /dev/null; kill "$pid" 2> /dev/null; echo "■ $n detenido (pid $pid)"; else echo "· $n ya no estaba corriendo"; fi
        rm -f ".logs/$n.pid"
      else echo "· $n no lo arrancó este script"; fi
    done
    exit 0 ;;
esac

arrancar portal "$PORTAL" npx $PORTAL --strictPort
# el planificador se empaqueta primero (esbuild) y luego queda en un bucle de 60 s
npx esbuild planificador.ts --bundle --platform=node --format=cjs --outfile=.planificador.cjs --log-level=error || { echo "✗ no se pudo empaquetar el planificador"; exit 1; }
arrancar planificador "$PLANI" node .planificador.cjs

i=0; while [ $i -lt 30 ]; do
  if curl -s -o /dev/null http://127.0.0.1:5173/; then echo "✓ portal listo → http://127.0.0.1:5173/ (pestaña «En vivo»)"; exit 0; fi
  i=$((i + 1)); sleep 1
done
echo "✗ el portal no respondió en 30 s; revisa estilo/.logs/portal.log"; exit 1
