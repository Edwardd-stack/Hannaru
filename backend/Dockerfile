FROM node:22-alpine AS base
WORKDIR /app/backend

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM base
ENV NODE_ENV=production
COPY --from=build /app/backend/package.json ./
COPY --from=build /app/backend/node_modules node_modules
COPY --from=build /app/backend/dist dist
# For the demo data: node scripts/seed.mjs
COPY scripts/seed.mjs scripts/
COPY apps/hannaru-api/src/database/seed.sql apps/hannaru-api/src/database/
# The official schemas come in through a second build context.
COPY --from=contracts schemas /app/contracts/vda5050/schemas
USER node
HEALTHCHECK --interval=5s --timeout=3s --start-period=60s --retries=5 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:3007/graphql').then((r) => process.exit(r.status < 500 ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/apps/hannaru-api/main"]
