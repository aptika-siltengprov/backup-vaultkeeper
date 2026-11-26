# ── Build stage: Frontend ─────────────────────────────────────
FROM node:24-slim AS frontend-build

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable && corepack prepare pnpm@12.15.0 --activate

WORKDIR /workspace

# Install deps first (layer cache)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/frontend/package.json apps/frontend/package.json
RUN pnpm install --frozen-lockfile --filter meeatwork-frontend...

# Copy source and build assets
COPY apps/frontend/index.html apps/frontend/tsconfig.json apps/frontend/tsconfig.app.json apps/frontend/tsconfig.node.json apps/frontend/vite.config.ts apps/frontend/components.json apps/frontend/
COPY apps/frontend/src/ apps/frontend/src/
COPY apps/frontend/public/ apps/frontend/public/
COPY CLIENT.md ./
RUN pnpm --filter meeatwork-frontend run build

# ── Production stage: Nginx Gateway ───────────────────────────
FROM nginx:1-alpine AS production

# Remove default config
RUN rm /etc/nginx/conf.d/default.conf

# Copy routing configuration
COPY nginx/nginx.conf /etc/nginx/nginx.conf

# Copy compiled SPA static files from build stage
COPY --from=frontend-build /workspace/apps/frontend/dist/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost/health || exit 1
