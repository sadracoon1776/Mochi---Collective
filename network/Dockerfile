# Build and verify from a clean checkout before producing the runtime image.
FROM node:22-alpine AS verify
WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY . .
RUN npm run check \
    && npm test \
    && MOCHI_SQLITE_CHECK_DB=/tmp/mochi-verify.sqlite npm run sqlite:check \
    && rm -f /tmp/mochi-verify.sqlite /tmp/mochi-verify.sqlite-shm /tmp/mochi-verify.sqlite-wal

# Keep the production image limited to runtime code and its required SQLite assets.
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev

COPY agent-runtime.mjs agent-runtime-state.mjs agent-state.mjs server.mjs collective-memory.mjs github-executor.mjs worker.js event.schema.json emitted-event.schema.json sqlite-store.mjs sqlite-service.mjs sqlite-service-server.mjs ./
COPY scripts/ ./scripts/
COPY sqlite/ ./sqlite/

# Verify the final image contains every file referenced by the package checks
# and can load/apply the SQLite migration using Node 22's built-in node:sqlite.
RUN npm run check \
    && MOCHI_SQLITE_CHECK_DB=/tmp/mochi-runtime-check.sqlite npm run sqlite:check \
    && rm -f /tmp/mochi-runtime-check.sqlite /tmp/mochi-runtime-check.sqlite-shm /tmp/mochi-runtime-check.sqlite-wal

CMD ["node", "agent-runtime.mjs"]
