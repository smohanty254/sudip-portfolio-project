# Fastify runtime image with Cosmos managed identity
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build --workspace @showcase/api-fastify

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/services/api-fastify/dist ./services/api-fastify/dist
COPY --from=build /app/services/api-fastify/package.json ./services/api-fastify/package.json
USER node
EXPOSE 4000
CMD ["node", "services/api-fastify/dist/server.js"]
