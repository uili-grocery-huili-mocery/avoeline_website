# Production image for Avoeline (AWS Lightsail via deploy/docker-compose.prod.yml).
# The same image runs the web app (`npm run start`) and the scheduled-jobs worker
# (`node scripts/cron/run.mjs`). No secrets are baked in: .dockerignore excludes every
# .env file, and runtime secrets come from the server's env file.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
# .npmrc carries legacy-peer-deps=true (same install as CI and Vercel).
COPY package.json package-lock.json .npmrc ./
# Git hooks are for developers, not the image.
ENV HUSKY=0
RUN npm ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1

# Public values Next.js inlines into the browser bundle at build time (safe to be public:
# the anon key only works through row-level security).
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY

# Server-only key placeholder for the build step only (same as CI). Static pages that read
# data at build time fall back to empty and refresh within 60 s at runtime with the real
# key. This placeholder never reaches the runner stage.
RUN SUPABASE_SERVICE_ROLE_KEY=build-placeholder-not-a-real-key-000000 npm run build
# Runtime needs production dependencies only (smaller image, faster pulls on the server).
RUN npm prune --omit=dev
# Drop the build-time data cache: it holds the empty results read against the placeholder
# database, and entries without a revalidate time would never expire. Production starts
# with an empty cache and fills it from the real database on first request.
RUN rm -rf .next/cache

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/next.config.ts ./
# Scheduled-jobs runner (plain Node, no build step) for the `cron` service.
COPY --from=builder --chown=node:node /app/scripts/cron ./scripts/cron
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
