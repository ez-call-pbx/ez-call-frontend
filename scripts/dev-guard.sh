#!/usr/bin/env bash
#
# dev-guard.sh — wrapper paliativo do `next dev` (Next 16 / Turbopack)
#
# PROBLEMA (2026-06-02): o dev server do Turbopack (default no Next 16) vaza
# memória ao longo de sessões longas. O heap do V8 cresce até o teto auto
# (~18GB nesta máquina) e o processo morre com:
#   "FATAL ERROR: ... JavaScript heap out of memory"
# Antes de morrer, o processo de ~17GB joga o Mac em swap por minutos.
#
# CONTENÇÃO (não é a correção — o bug é do Turbopack, não do nosso código):
#   1. Limita o heap do V8 (NODE_OPTIONS=--max-old-space-size) para o processo
#      morrer RÁPIDO, antes de travar a máquina.
#   2. Reinicia o `next dev` automaticamente quando ele cai por OOM.
#
# Para rodar SEM o paliativo (ex.: depurar): `yarn dev:plain`.
# Para ajustar o teto de heap:                `DEV_HEAP_MB=8192 yarn dev`.
# Para capturar trace de memória do Turbopack: `NEXT_TURBOPACK_TRACING=1 yarn dev`
#   (gera .next-profiles/trace-turbopack — use só em sessão curta, o trace
#    consome memória extra).

set -u

# Resolve o diretório do projeto a partir da localização do script (robusto a CWD).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
cd "$PROJECT_DIR" || exit 1

NEXT_BIN="$PROJECT_DIR/node_modules/.bin/next"
if [ ! -x "$NEXT_BIN" ]; then
  echo "[dev-guard] não encontrei $NEXT_BIN — rode 'yarn install' primeiro." >&2
  exit 1
fi

# Teto de heap em MB. Calibrado com medição (scripts/dev-ab.sh): o working-set
# SAUDÁVEL deste app após compilar todas as rotas é ~4.5GB e o GC mantém nesse
# nível sob HMR/proxy. 8192 fica acima disso (sem falso-restart em trabalho
# legítimo) e MUITO abaixo dos 17GB do OOM e da RAM (sem thrash). Override: DEV_HEAP_MB.
HEAP_MB="${DEV_HEAP_MB:-8192}"
export NODE_OPTIONS="--max-old-space-size=${HEAP_MB}${NODE_OPTIONS:+ ${NODE_OPTIONS}}"

# Trava de segurança: várias quedas em pouco tempo = erro real (porta ocupada,
# config quebrada), não vazamento. Nesse caso paramos em vez de reiniciar pra sempre.
MAX_FAST_RESTARTS=3
FAST_WINDOW=30   # segundos
fast=0
stop=0

# Ctrl-C / TERM encerram o guard de vez (não reiniciam).
trap 'stop=1' INT TERM

echo "[dev-guard] heap cap ${HEAP_MB}MB | auto-restart on OOM | NODE_OPTIONS=${NODE_OPTIONS}"

while [ "$stop" -eq 0 ]; do
  start=$(date +%s)
  "$NEXT_BIN" dev "$@"
  code=$?
  elapsed=$(( $(date +%s) - start ))

  # Saída limpa = só Ctrl-C (130), TERM (143) ou a flag de parada (stop=1).
  # NÃO incluir exit 0 aqui: o OOM do Turbopack mata um worker e o `next dev`
  # retorna 0 ao sair — tratar 0 como "limpo" deixava o AUTO-RESTART MORTO
  # (o paliativo nunca reiniciava após o OOM). Exit 0 inesperado agora cai no
  # restart abaixo; uma falha real e imediata é contida pelo guard de
  # fast-restart (MAX_FAST_RESTARTS em <FAST_WINDOW s).
  if [ "$stop" -eq 1 ] || [ "$code" -eq 130 ] || [ "$code" -eq 143 ]; then
    echo "[dev-guard] encerrando (exit ${code})."
    exit "$code"
  fi

  echo "[dev-guard] next dev caiu (exit ${code}) após ${elapsed}s — provável OOM do Turbopack."

  if [ "$elapsed" -lt "$FAST_WINDOW" ]; then
    fast=$((fast + 1))
    if [ "$fast" -ge "$MAX_FAST_RESTARTS" ]; then
      echo "[dev-guard] ${fast} quedas em <${FAST_WINDOW}s — isso é erro real, não OOM. Abortando." >&2
      exit "$code"
    fi
  else
    fast=0
  fi

  echo "[dev-guard] reiniciando em 2s... (o primeiro request vai recompilar — normal)"
  sleep 2
done
