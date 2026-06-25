# ── Build stage ──────────────────────────────────────────────
FROM node:24-slim AS build

WORKDIR /app

# Install deps first (layer cache)
COPY package.json package-lock.json ./
RUN npm ci

# Copy source and compile
COPY tsconfig.json tsconfig.build.json ./
COPY src/ src/
RUN npm run build

# ── Production stage ────────────────────────────────────────
FROM node:24-slim AS production

# better-sqlite3 needs build tooling at npm ci time
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini curl \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Production deps only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Compiled output from build stage
COPY --from=build /app/dist/ dist/

# Create data & uploads dirs owned by non-root user
RUN groupadd -r appuser && useradd -r -g appuser -m appuser \
 && mkdir -p /app/data /app/uploads \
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
