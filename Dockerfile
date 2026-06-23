# Dockerfile (prod) — ez-call-frontend (Next.js 16, output: "standalone")
#
# As variáveis NEXT_PUBLIC_* são "assadas" no bundle durante `next build`
# (build-time), por isso entram como ARG aqui — NÃO como env de runtime.
# Consequência: a imagem é específica do ambiente (dev e prod são builds
# distintos). O docker-compose de prod passa esses ARGs via `build.args`,
# lendo do .env do servidor.
#
# Contrato: imagem auto-contida (standalone). NÃO declarar `volumes:` no
# docker-compose.yaml de prod — um mount sobrescreveria o build.
#
# Dev NÃO usa este Dockerfile: o `next dev` roda no host (ver scripts/dev-guard.sh).

# ---- Estágio 1: build ----
FROM node:22-alpine AS builder
WORKDIR /app

# libc6-compat: o SWC/Next precisa em Alpine (musl).
RUN apk add --no-cache libc6-compat

# Dependências primeiro (camada cacheável).
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

# Código (node_modules/.next são ignorados via .dockerignore).
COPY . .

# Env público assado no bundle (build-time). Valores vêm de build.args no compose.
ARG NEXT_PUBLIC_BASE_PATH
ARG NEXT_PUBLIC_BACKEND_URL
ARG NEXT_PUBLIC_AGENT_WS_URL
ARG NEXT_PUBLIC_SERVER_WS_URL
ARG NEXT_PUBLIC_PRODUCTION
ENV NEXT_PUBLIC_BASE_PATH=$NEXT_PUBLIC_BASE_PATH \
    NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL \
    NEXT_PUBLIC_AGENT_WS_URL=$NEXT_PUBLIC_AGENT_WS_URL \
    NEXT_PUBLIC_SERVER_WS_URL=$NEXT_PUBLIC_SERVER_WS_URL \
    NEXT_PUBLIC_PRODUCTION=$NEXT_PUBLIC_PRODUCTION \
    NEXT_TELEMETRY_DISABLED=1

RUN yarn build

# ---- Estágio 2: runtime ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# standalone já traz o server.js + node_modules mínimos; static e public à parte.
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["node", "server.js"]
