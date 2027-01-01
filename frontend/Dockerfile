FROM node:24-slim AS obra
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=obra /app/package.json ./
COPY --from=obra /app/node_modules ./node_modules
COPY --from=obra /app/public ./public
COPY --from=obra --chown=node /app/.next ./.next
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
