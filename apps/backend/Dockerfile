# ── Build stage ──────────────────────────────────────────────
FROM node:24-slim AS build

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable && corepack prepare pnpm@12.15.0 --activate

WORKDIR /workspace

# Install deps first (layer cache)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
RUN pnpm install --frozen-lockfile --filter meeatwork-backend...

# Copy source, compile, and assemble standalone prod bundle
COPY apps/backend/tsconfig.json apps/backend/tsconfig.build.json apps/backend/
COPY apps/backend/src/ apps/backend/src/
RUN pnpm --filter meeatwork-backend run build \
 && pnpm --filter meeatwork-backend deploy --prod --legacy /prod/backend

# ── Production stage ────────────────────────────────────────
FROM node:24-slim AS production

RUN apt-get update \
 && apt-get install -y --no-install-recommends tini curl git \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Production deps and compiled output from build stage
COPY --from=build /prod/backend/ ./
COPY --from=build /workspace/apps/backend/dist/ dist/

# Create data, uploads & backups dirs owned by non-root user
RUN groupadd -r appuser && useradd -r -g appuser -m appuser \
 && mkdir -p /app/data /app/uploads /app/backups \
 && chown -R appuser:appuser /app

USER appuser

# Defaults (overridable in compose)
ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/app/data/auth.db

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:3000/api/health || exit 1

# tini as PID 1 for proper signal forwarding
ENTRYPOINT ["tini", "--"]
CMD ["node", "dist/server.js"]
