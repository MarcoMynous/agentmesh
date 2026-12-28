FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@12.6.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/worker ./apps/worker
COPY fixtures ./fixtures

RUN pnpm install --frozen-lockfile
RUN pnpm --filter @agentmesh/worker... build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV WORKER_PORT=4100

COPY --from=base /app /app

EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4100/health || exit 1

CMD ["node", "apps/worker/dist/index.js"]
