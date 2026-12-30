FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_DEMO_LOGIN_ID
ARG NEXT_PUBLIC_DEMO_PASSWORD
RUN npm run build && npm prune --omit=dev && rm -rf .next/cache

FROM base
ENV NODE_ENV=production
COPY --from=build /app/package.json /app/next.config.js /app/next-i18next.config.js ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/public public
COPY --from=build /app/.next .next
USER node
HEALTHCHECK --interval=5s --timeout=3s --start-period=60s --retries=5 \
	CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/login"]
CMD ["node_modules/.bin/next", "start"]
