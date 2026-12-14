FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY VERSION app.js server.js ./
COPY public/ ./public/
COPY views/ ./views/

USER node
EXPOSE 3000
CMD ["node", "server.js"]
