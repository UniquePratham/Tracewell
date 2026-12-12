FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV DATABASE_URL="postgresql://build:build@localhost:5432/tracewell?sslmode=require"
ENV DIRECT_URL="postgresql://build:build@localhost:5432/tracewell?sslmode=require"
# Build-time placeholders only. The runtime image never receives these; real
# secrets come from .env.production via docker compose.
ENV SESSION_SECRET="build-only-session-secret-not-used-at-runtime"
ENV EVIDENCE_MASTER_KEY="build-only-evidence-key-not-used-at-runtime"
ENV CAPABILITY_SIGNING_SECRET="build-only-capability-secret-not-used-at-runtime"
RUN npx prisma generate && npm run build

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup -S tracewell && adduser -S tracewell -G tracewell
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma
USER tracewell
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
CMD ["node", "server.js"]
