FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY tsconfig*.json ./
COPY services/api-express ./services/api-express
RUN npm ci --workspace @showcase/api-express
RUN npm run build --workspace @showcase/api-express

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production EXPRESS_PORT=4001
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/services/api-express/dist ./services/api-express/dist
COPY --from=build /app/services/api-express/package.json ./services/api-express/package.json
USER node
EXPOSE 4001
CMD ["node", "services/api-express/dist/server.js"]
