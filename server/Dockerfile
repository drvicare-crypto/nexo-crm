# Nexo CRM Server — imagen lista para desplegar (Render, Fly.io, VPS…)
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY tsconfig.json ./
COPY src ./src
RUN npm install --no-save typescript@^5.8.0 && npx tsc -p tsconfig.json

ENV NODE_ENV=production
EXPOSE 8787

CMD ["node", "dist/index.js"]
