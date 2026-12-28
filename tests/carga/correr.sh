#!/bin/bash
# Escalera completa: 1 → 1,000 usuarios, golpe de 1,000 a la vez y ronda de avisos. Uso: tests/carga/correr.sh <carpeta de salida> [repo a probar]
set -u; D=$(cd "$(dirname "$0")" && pwd); export SALIDA=${1:-/tmp/vortex-carga}; REPO=${2:-$D/../..}; K6=${K6:-k6}; mkdir -p "$SALIDA"; ulimit -n 65535 2>/dev/null
node "$D/servidor.mjs" "$REPO" > "$SALIDA/servidor.log" 2>&1 & SRV=$!; trap 'kill $SRV 2>/dev/null' EXIT; for i in $(seq 60); do curl -s localhost:8805/estado >/dev/null && break; sleep 1; done
for n in ${NIVELES:-1 10 25 50 100 250 500 750 1000}; do a=$(curl -s localhost:8805/estado); (sleep 25; curl -s localhost:8805/estado > "$SALIDA/medio-$n.json") & "$K6" run -q -e VUS=$n -e DUR=${DUR:-35s} -e SALIDA="$SALIDA" --summary-export "$SALIDA/k6-$n.json" "$D/carga.js" > "$SALIDA/k6-$n.txt" 2>&1; echo "{\"antes\":$a,\"despues\":$(curl -s localhost:8805/estado)}" > "$SALIDA/srv-$n.json"; echo "nivel $n listo"; done
curl -s localhost:8805/limpiar >/dev/null; "$K6" run -q -e VUS=${GOLPE_VUS:-1000} -e GOLPE=1 -e SALIDA="$SALIDA" --summary-export "$SALIDA/k6-golpe.json" "$D/carga.js" > "$SALIDA/k6-golpe.txt" 2>&1; echo "golpe listo"
curl -s 'localhost:8805/precio?v=150000' >/dev/null; : > "$SALIDA/rondas.txt"; for i in $(seq 8); do curl -s localhost:8805/ronda >> "$SALIDA/rondas.txt"; echo >> "$SALIDA/rondas.txt"; done; curl -s 'localhost:8805/precio?v=100' >/dev/null
sleep 3; "$K6" run -q -e VUS=10 -e DUR=15s -e SALIDA="$SALIDA" --summary-export "$SALIDA/k6-recuperacion.json" "$D/carga.js" > "$SALIDA/k6-recuperacion.txt" 2>&1; echo FIN
