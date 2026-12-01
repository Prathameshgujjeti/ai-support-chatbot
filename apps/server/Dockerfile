# syntax=docker/dockerfile:1

FROM node:22-slim AS widget
WORKDIR /widget
COPY apps/widget/package*.json ./
RUN npm ci
COPY apps/widget/ ./
RUN npm run build

# ---- Build stage: install all deps, generate Prisma client, compile TS ----
FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY apps/server/package.json apps/server/package-lock.json ./
RUN npm ci

# Prisma 7 generates the client as TypeScript into src/generated, so it is
# compiled together with the app.
COPY apps/server/prisma ./prisma
COPY apps/server/prisma.config.ts apps/server/tsconfig.json apps/server/tsconfig.build.json ./
COPY apps/server/src ./src
RUN npx prisma generate && npm run build && npm prune --omit=dev

# ---- Runtime stage: only production deps and compiled JS -----------------
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
# The migrate CLI reads the database URL from here.
COPY --from=build --chown=node:node /app/prisma.config.ts ./
COPY --chown=node:node apps/server/package.json ./
COPY --from=widget --chown=node:node /widget/dist/widget.js ./public/widget.js

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Apply pending migrations, then start the server.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
