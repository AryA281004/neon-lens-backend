# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=20.17.0

# ============================================================
# BASE
# ============================================================

FROM node:${NODE_VERSION}-alpine AS base

WORKDIR /app

ENV NODE_ENV=production \
    NODE_OPTIONS=--enable-source-maps \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

# dumb-init:
# - proper PID 1
# - signal forwarding
# - zombie process reaping
RUN apk add --no-cache dumb-init


# ============================================================
# DEPENDENCIES
# Production dependencies only
# ============================================================

FROM base AS dependencies

COPY package.json package-lock.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev


# ============================================================
# RUNTIME
# Minimal production image
# ============================================================

FROM base AS runtime

# Use the non-root user already provided by the official
# Node Alpine image.
USER node

# Production dependencies
COPY --from=dependencies \
     --chown=node:node \
     /app/node_modules \
     ./node_modules

# Application metadata
COPY --chown=node:node \
     package.json \
     ./

# Application source
COPY --chown=node:node \
     server.js \
     ./

COPY --chown=node:node \
     src \
     ./src

# Application port
EXPOSE 3000

# ============================================================
# CONTAINER HEALTH
# ============================================================

HEALTHCHECK \
    --interval=30s \
    --timeout=5s \
    --start-period=15s \
    --retries=3 \
    CMD node -e "\
      const http = require('http'); \
      const req = http.get( \
        'http://127.0.0.1:3000/login', \
        res => { \
          res.resume(); \
          process.exit(res.statusCode >= 200 && res.statusCode < 400 ? 0 : 1); \
        } \
      ); \
      req.on('error', () => process.exit(1)); \
      req.setTimeout(4000, () => { \
        req.destroy(); \
        process.exit(1); \
      }); \
    "

# ============================================================
# PROCESS MANAGEMENT
# ============================================================

ENTRYPOINT ["dumb-init", "--"]

CMD ["node", "server.js"]