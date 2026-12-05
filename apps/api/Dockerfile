# API (NestJS + Prisma + Puppeteer). Build a partir da raiz do monorepo:
#   docker build -f apps/api/Dockerfile -t refrigeracao-api .
FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS build
# Chromium do sistema para o PDF (o download do Puppeteer fica desligado).
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter "@refrigeracao/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @refrigeracao/shared build \
 && pnpm --filter @refrigeracao/api exec prisma generate \
 && pnpm --filter @refrigeracao/api build

FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-dejavu-core ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium PORT=3333 STORAGE_DIR=/data/storage
COPY --from=build /app /app
RUN useradd -m app && mkdir -p /data/storage && chown -R app /data
USER app
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3333/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migrations versionadas na subida (nunca db push em produção).
CMD ["sh", "-c", "cd apps/api && npx prisma migrate deploy && node dist/main.js"]
