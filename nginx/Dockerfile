# ── Build stage: Frontend ─────────────────────────────────────
FROM node:24-slim AS frontend-build

WORKDIR /app

# Install deps first (layer cache)
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

# Copy source and build assets
COPY frontend/index.html frontend/tsconfig.json frontend/tsconfig.app.json frontend/tsconfig.node.json frontend/vite.config.ts ./
COPY frontend/components.json ./
COPY frontend/src/ src/
COPY frontend/public/ public/
RUN npm run build

# ── Production stage: Nginx Gateway ───────────────────────────
FROM nginx:1-alpine AS production

# Remove default config
RUN rm /etc/nginx/conf.d/default.conf

# Copy routing configuration
COPY nginx/nginx.conf /etc/nginx/nginx.conf

# Copy compiled SPA static files from build stage
COPY --from=frontend-build /app/dist/ /usr/share/nginx/html/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost/health || exit 1
