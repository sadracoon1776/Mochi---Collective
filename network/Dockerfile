# Verify the complete source tree before producing the runtime image.
FROM node:22-alpine AS verify
WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev
COPY . .
RUN npm run check \
    && npm test \
    && MOCHI_SQLITE_CHECK_DB=/tmp/mochi-verify.sqlite npm run sqlite:check \
    && rm -f /tmp/mochi-verify.sqlite /tmp/mochi-verify.sqlite-shm /tmp/mochi-verify.sqlite-wal

# Keep the runtime image limited to runtime code and required SQLite assets.
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev

COPY agent-runtime.mjs agent-runtime-state.mjs agent-state.mjs autonomy-policy.mjs server.mjs collective-memory.mjs github-executor.mjs worker.js event.schema.json emitted-event.schema.json local-bridge.mjs local-agent-worker.mjs sqlite-store.mjs ./
COPY scripts/ ./scripts/
COPY sqlite/ ./sqlite/

RUN npm run check \
    && MOCHI_SQLITE_CHECK_DB=/tmp/mochi-runtime-check.sqlite npm run sqlite:check \
    && rm -f /tmp/mochi-runtime-check.sqlite /tmp/mochi-runtime-check.sqlite-shm /tmp/mochi-runtime-check.sqlite-wal

CMD ["node", "agent-runtime.mjs"]
