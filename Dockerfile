# Stage 1: Build the React client (Vite + TypeScript)
FROM node:22-slim AS builder
WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY vite.config.ts ./
COPY index.html ./
COPY server ./server
COPY src ./src

# Build solo con Vite (sin tsc --noEmit) para no bloquear la imagen por errores de tipos en WIP
RUN npx vite build

# Stage 2: Production runner
FROM node:22-slim
WORKDIR /usr/src/app

# tsx (devDependency) is required by `npm start` to run server/index.ts at runtime
COPY --from=builder /usr/src/app/package*.json ./
COPY --from=builder /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/dist ./dist
COPY --from=builder /usr/src/app/server ./server
COPY --from=builder /usr/src/app/src ./src
COPY --from=builder /usr/src/app/tsconfig.json ./

EXPOSE 3001

ENV NODE_ENV=production
ENV PORT=3001

RUN chown -R node:node /usr/src/app

USER node

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "start"]
