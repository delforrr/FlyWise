#!/usr/bin/env bash
# Actualiza FlyWise en la VM: descarga imágenes, respalda la base, migra y reinicia.
# Si la migración falla, la versión anterior sigue funcionando.
set -euo pipefail
cd "$(dirname "$0")"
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
"${COMPOSE[@]}" up -d
"${COMPOSE[@]}" ps
