# ─── Stage 1: build React/Vite app ───────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Install deps first for layer caching
COPY package.json package-lock.json ./
RUN npm ci --frozen-lockfile

# Build-time env — backend URL injected at build time
ARG VITE_API_BASE_URL=http://localhost:9000
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

# Copy source and build
COPY . .
RUN npm run build


# ─── Stage 2: serve with Nginx ────────────────────────────────────────────────
FROM nginx:1.27-alpine AS final

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our SPA nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built static files from stage 1
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost/health.txt 2>/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
