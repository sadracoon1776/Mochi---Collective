FROM node:22-alpine
WORKDIR /app
COPY package.json agent-runtime.mjs collective-memory.mjs github-executor.mjs worker.js event.schema.json ./
RUN npm run check
ENV NODE_ENV=production
CMD ["node", "agent-runtime.mjs"]
