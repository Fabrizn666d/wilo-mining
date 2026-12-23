FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY public ./public
COPY server ./server
COPY scripts ./scripts
RUN mkdir .openai && echo '{}' > .openai/hosting.json && npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist/server ./dist/server
COPY server/node.js server/postgres.js server/service.js server/evidence.js server/offline.js server/backup.js server/recovery.js server/maintenance.js ./server/
COPY db/postgres.sql ./db/
COPY public/domain.js public/operations.js public/compliance.js public/offline-domain.js public/onboarding.js public/backup.js public/pilot.js public/release.js ./public/
COPY scripts/recovery.mjs scripts/maintenance.mjs ./scripts/
RUN mkdir /backups && chown node:node /backups && chmod 700 /backups
USER node
EXPOSE 3000
CMD ["node","server/node.js"]
