#!/usr/bin/env bash
# Actualiza FlyWise en la VM: descarga imágenes, respalda la base, migra y reinicia.
# Si la migración falla, la versión anterior sigue funcionando.
# Uso: [FLYWISE_TAG=<sha>] bash deploy/actualizar.sh  (sin etiqueta, :latest)
set -euo pipefail
cd "$(dirname "$0")"
# Compose la toma del entorno para api, migrar y web; exportada aunque venga vacía.
export FLYWISE_TAG="${FLYWISE_TAG:-latest}"
echo "Versión: $FLYWISE_TAG"
COMPOSE=(docker compose -f docker-compose.prod.yml)
RESPALDOS="$HOME/respaldos"

"${COMPOSE[@]}" pull
"${COMPOSE[@]}" up -d --wait postgres redis
mkdir -p "$RESPALDOS"
ARCHIVO="$RESPALDOS/flywise_$(date +%Y%m%d_%H%M%S).dump"
"${COMPOSE[@]}" exec -T postgres pg_dump -U flywise -Fc flywise_db >"$ARCHIVO"
echo "Respaldo: $ARCHIVO"
# Se conservan los 3 más recientes: el disco de la VM es chico.
ls -1t "$RESPALDOS"/flywise_*.dump | tail -n +4 | xargs -r rm --
"${COMPOSE[@]}" run --rm migrar
# Las imágenes corren sin root: un volumen de cargas creado por versiones anteriores
# queda de root y hay que cederlo a node (no hace nada si ya lo es).
"${COMPOSE[@]}" run --rm --no-deps --user root api chown -R node:node /datos/cargas
"${COMPOSE[@]}" up -d
# Compose no recrea Caddy cuando solo cambia el contenido del Caddyfile montado.
"${COMPOSE[@]}" restart caddy
"${COMPOSE[@]}" ps
