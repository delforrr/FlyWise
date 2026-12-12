# Imagen única para la API y el worker: FLYWISE_ROL elige qué proceso arranca.
# Conserva las dependencias de desarrollo para poder ejecutar en el mismo
# contenedor las tareas de una vez (npm run db:migrar, npm run db:admin).
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-client \
  && rm -rf /var/lib/apt/lists/*

# Sin root: el código y el volumen de cargas pertenecen al usuario node de la imagen base.
# db:migrar vuelve a emitir el contrato en src/, así que /app debe ser escribible por node.
RUN mkdir -p /app /datos/cargas && chown node:node /app /datos/cargas
WORKDIR /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

COPY --chown=node:node . .
# prebuild emite el contrato de Prisma (src/infraestructura/postgres/generated).
RUN npm run build

ENV NODE_ENV=production
# api | worker | todo. La VM de 1 GB (deploy/docker-compose.prod.yml) usa "todo" para ahorrar
# memoria; con más recursos conviene separar api y worker en dos servicios.
ENV FLYWISE_ROL=api
EXPOSE 3001
CMD ["sh", "-c", "if [ \"$FLYWISE_ROL\" = worker ]; then exec node dist/main-worker.js; else exec node dist/main.js; fi"]
