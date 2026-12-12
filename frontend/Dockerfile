FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# La regla de proxy /api/** se fija en el build (nuxt.config.ts): la URL interna del
# backend debe llegar como argumento de construcción.
ARG FLYWISE_API_URL
ENV FLYWISE_API_URL=$FLYWISE_API_URL
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/.output ./.output
# La salida es de solo lectura en ejecución: basta con no correr como root.
USER node
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
