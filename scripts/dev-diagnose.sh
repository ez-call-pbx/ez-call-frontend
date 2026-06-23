#!/usr/bin/env bash
#
# dev-diagnose.sh — sessão de diagnóstico do vazamento de memória do `next dev`
#                   (Turbopack, Next 16). Ver scripts/dev-guard.sh p/ o contexto.
#
# Diferente do guard (que CONTÉM): este COLETA evidência de ONDE/QUANTO o heap
# cresce, pra decidir entre reportar upstream, mudar config ou cair pra --webpack.
# NÃO reinicia — queremos que morra e deixe os artefatos.
#
# IMPORTANTE: o `next dev` é só um launcher (~67MB). Quem compila e VAZA é o
# processo FILHO `next-server`. Este script descobre e amostra o FILHO, e é o
# PID do filho que deve receber o SIGUSR2 do heap snapshot.
#
# COMO USAR
#   1. Pare o dev server normal (este sobe outro na MESMA porta 3000).
#   2. yarn dev:diagnose
#   3. Use o app DE VERDADE: NAVEGUE entre páginas (o vazamento é por-navegação,
#      não por tempo ocioso). Quanto mais rotas distintas, mais cresce.
#   4. Tire 2 heap snapshots PEQUENOS e ESPAÇADOS (o comando `kill -USR2 <PID>` é
#      impresso) — ex.: logo após 1 página, e depois de visitar mais ~5. Snapshot
#      cedo = arquivo pequeno e seguro. Abra os DOIS no Chrome DevTools → aba
#      Memory → modo "Comparison" e ordene por delta (#Delta / Size Delta): os
#      objetos que mais crescem entre eles SÃO o vazamento.
#   5. Ao cair (OOM) ou Ctrl-C, os artefatos ficam em:
#        - dev-mem.csv ............. curva RSS do next-server no tempo (manda pra mim)
#        - Heap.*.heapsnapshot ..... snapshots V8 (abrir no DevTools)
#        - .next/dev/trace-turbopack  trace de compilação (só se DEV_TRACE=1)
#
# AJUSTES (env):
#   DEV_HEAP_MB  (default 4096)  teto do old-space; baixo p/ vazar/dump em minutos.
#   SAMPLE_SEC   (default 10)    intervalo de amostragem da RSS.
#   DEV_TRACE    (default off)   =1 liga NEXT_TURBOPACK_TRACING (CUIDADO: infla a
#                                memória e gera centenas de MB/min — use só p/
#                                analisar tempo de compilação, NÃO p/ medir leak).

set -u

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_DIR" || exit 1

NEXT_BIN="$PROJECT_DIR/node_modules/.bin/next"
if [ ! -x "$NEXT_BIN" ]; then
  echo "[diagnose] não encontrei $NEXT_BIN — rode 'yarn install'." >&2
  exit 1
fi

HEAP_MB="${DEV_HEAP_MB:-4096}"
SAMPLE_SEC="${SAMPLE_SEC:-10}"
MEM_CSV="$PROJECT_DIR/dev-mem.csv"

# Heap cap (vaza/dump em minutos) + snapshot automático perto do limite (rede de
# segurança) + snapshot sob demanda via SIGUSR2. NODE_OPTIONS é HERDADO pelo
# filho next-server (onde o heap JS estoura), que é quem queremos medir/dumpar.
export NODE_OPTIONS="--max-old-space-size=${HEAP_MB} --heapsnapshot-near-heap-limit=2 --heapsnapshot-signal=SIGUSR2${NODE_OPTIONS:+ ${NODE_OPTIONS}}"
[ "${DEV_TRACE:-0}" = "1" ] && export NEXT_TURBOPACK_TRACING=1

echo "ts_iso,elapsed_s,server_rss_mb" > "$MEM_CSV"

"$NEXT_BIN" dev "$@" &
LAUNCHER_PID=$!

cleanup() {
  [ -n "${SAMPLER_PID:-}" ] && kill "$SAMPLER_PID" 2>/dev/null
  kill "$LAUNCHER_PID" 2>/dev/null
}
trap cleanup INT TERM EXIT

# Descobre o filho next-server (quem vaza). Pode demorar 1-2s pra aparecer.
SERVER_PID=""
for _ in $(seq 1 60); do
  SERVER_PID=$(pgrep -P "$LAUNCHER_PID" 2>/dev/null | head -1)
  [ -n "$SERVER_PID" ] && break
  sleep 0.25
done
[ -z "$SERVER_PID" ] && SERVER_PID="$LAUNCHER_PID"   # fallback

echo "[diagnose] launcher PID=$LAUNCHER_PID | next-server PID=$SERVER_PID | heap cap ${HEAP_MB}MB | trace=${DEV_TRACE:-0}"
echo "[diagnose] >>> heap snapshot:  kill -USR2 $SERVER_PID  <<< (tire 2 espaçados e compare no Chrome DevTools → Memory → Comparison)"

# Amostrador da RSS do next-server (o processo que vaza).
start=$(date +%s)
(
  while kill -0 "$SERVER_PID" 2>/dev/null; do
    rss_kb=$(ps -o rss= -p "$SERVER_PID" 2>/dev/null | tr -d ' ')
    if [ -n "$rss_kb" ]; then
      printf '%s,%s,%s\n' "$(date +%Y-%m-%dT%H:%M:%S)" "$(( $(date +%s) - start ))" "$(( rss_kb / 1024 ))" >> "$MEM_CSV"
    fi
    sleep "$SAMPLE_SEC"
  done
) &
SAMPLER_PID=$!

wait "$LAUNCHER_PID"
code=$?
echo "[diagnose] next dev terminou (exit ${code}). Artefatos:"
echo "  - dev-mem.csv ($(( $(wc -l < "$MEM_CSV" 2>/dev/null) - 1 )) amostras)"
ls -1 "$PROJECT_DIR"/Heap.*.heapsnapshot 2>/dev/null | sed 's#.*/#  - #' || true
[ -f "$PROJECT_DIR/.next/dev/trace-turbopack" ] && echo "  - .next/dev/trace-turbopack"
