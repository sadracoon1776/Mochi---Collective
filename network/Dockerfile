FROM node:22-alpine
WORKDIR /app
COPY package.json agent-runtime.mjs ./
RUN npm run check
ENV NODE_ENV=production
CMD ["node", "agent-runtime.mjs"]
