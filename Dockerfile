FROM node:24-alpine AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk add --no-cache libc6-compat postgresql-client
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS operator
RUN addgroup --system --gid 1001 qnexus \
  && adduser --system --uid 1001 --ingroup qnexus qnexus
COPY --chown=qnexus:qnexus drizzle ./drizzle
COPY --chown=qnexus:qnexus scripts ./scripts
COPY --chown=qnexus:qnexus src ./src
COPY --chown=qnexus:qnexus tsconfig.json ./tsconfig.json
USER qnexus
ENTRYPOINT ["npm", "run", "identity:bootstrap", "--"]

FROM dependencies AS builder
COPY . .
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
RUN apk add --no-cache postgresql-client font-noto-cjk
RUN addgroup --system --gid 1001 qnexus \
  && adduser --system --uid 1001 --ingroup qnexus qnexus
COPY --from=builder --chown=qnexus:qnexus /app/.next/standalone ./
COPY --from=builder --chown=qnexus:qnexus /app/.next/static ./.next/static
COPY --from=builder --chown=qnexus:qnexus /app/node_modules/postgres ./node_modules/postgres
COPY --from=builder --chown=qnexus:qnexus /app/drizzle ./drizzle
COPY --from=builder --chown=qnexus:qnexus /app/app-assets ./app-assets
COPY --from=builder --chown=qnexus:qnexus /app/scripts/start-production.mjs ./scripts/start-production.mjs
COPY --from=builder --chown=qnexus:qnexus /app/scripts/seed-production-e2e.mjs ./scripts/seed-production-e2e.mjs
COPY --from=builder --chown=qnexus:qnexus /app/scripts/postgres-migrations.mjs ./scripts/postgres-migrations.mjs
USER qnexus
EXPOSE 3000
CMD ["node", "scripts/start-production.mjs"]
