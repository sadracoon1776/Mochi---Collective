FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY agent-runtime.mjs server.mjs collective-memory.mjs github-executor.mjs worker.js event.schema.json autonomy-policy.mjs local-bridge.mjs local-agent-worker.mjs sqlite-store.mjs ./
COPY sqlite/ ./sqlite/
COPY scripts/ ./scripts/
RUN npm run check
ENV NODE_ENV=production
CMD ["node", "agent-runtime.mjs"]
