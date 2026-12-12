# ────────────────────────────────────────────────────────────────────────────
# Stage 1: Builder
# ────────────────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS builder

WORKDIR /app

# Runtime memakai system chromium (CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium),
# jadi jangan unduh browser bawaan puppeteer saat install (hemat waktu & bandwidth).
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# Install dependencies (including devDeps for TypeScript compilation)
COPY package.json ./
# FIX: npm tidak mengenal --frozen-lockfile (itu flag pnpm).
# Pakai --ci untuk npm agar lockfile-exact dan tidak modifikasi package-lock.json.
COPY package-lock.json ./
# Network flaky: cache-mount /root/.npm supaya download yang terputus lanjut
# dari cache antar-build, plus fetch-retries tinggi. (Sama pola pip --retries di api.)
RUN --mount=type=cache,target=/root/.npm \
    npm ci --fetch-retries=10 --fetch-retry-maxtimeout=120000

# Copy source and compile TypeScript
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Prune devDependencies
RUN npm prune --production

# ────────────────────────────────────────────────────────────────────────────
# Stage 2: Runtime
# ────────────────────────────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS runtime

# Install Chromium + dependencies untuk Puppeteer/whatsapp-web.js
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    dbus \
    fonts-freefont-ttf \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libgbm1 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxss1 \
    ca-certificates \
    xdg-utils \
    && rm -rf /var/lib/apt/lists/*

# Non-root user untuk keamanan
RUN groupadd --system ppuser && useradd --system --create-home --gid ppuser ppuser

WORKDIR /app

# Copy compiled output + production node_modules (sudah ber-owner ppuser:ppuser)
COPY --from=builder --chown=ppuser:ppuser /app/dist ./dist
COPY --from=builder --chown=ppuser:ppuser /app/node_modules ./node_modules
COPY --chown=ppuser:ppuser package.json ./

# Buat direktori yang dibutuhkan untuk session dan logs (hanya chown direktori ini, hindari chown /app yang duplikasi node_modules)
RUN mkdir -p /app/wa-session /app/logs /app/.wwebjs_cache && chown -R ppuser:ppuser /app/wa-session /app/logs /app/.wwebjs_cache && chmod 777 /app/wa-session /app/logs /app/.wwebjs_cache

USER ppuser

# Set Chromium path untuk Puppeteer
ENV CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV NODE_ENV=production
ENV PORT=3100

STOPSIGNAL SIGTERM
EXPOSE 3100

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3100/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "dist/server.js"]
