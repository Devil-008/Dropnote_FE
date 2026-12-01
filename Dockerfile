# ============================================
# Stage 1: Build React/Vite application
# ============================================
FROM node:20-alpine AS builder

WORKDIR /app

# Install dependencies deterministically
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source
COPY . .

# API URL baked into the Vite bundle at build time
ARG VITE_API_BASE_URL=https://api.dropnote.tech/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

# Build production application
RUN npm run build


# ============================================
# Stage 2: Production Nginx server
# ============================================
FROM nginx:alpine AS runner

# Remove default Nginx content/config
RUN rm -rf /usr/share/nginx/html/* \
    && rm -f /etc/nginx/conf.d/default.conf

# Copy container Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy Vite production build
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:80/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
