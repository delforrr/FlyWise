#!/usr/bin/env bash
# Entorno aislado de pruebas e2e (docker-compose.test.yml: PostgreSQL en 5433 y Redis en 6380, en tmpfs).
#
#   npm run test:entorno:levantar   levanta los contenedores y deja flywise_test limpia
#   npm run test:e2e:entorno [-- …]  lo anterior y luego corre las e2e (acepta filtros de jest)
#   npm run test:entorno:detener    detiene y descarta el entorno
#
# El esquema se instala una sola vez en la base plantilla flywise_plantilla; cada corrida clona
# flywise_test desde ella (segundos) y vacía Redis. La plantilla se reinstala sola cuando cambia
# el contrato, las migraciones o su script: su huella queda como comentario de la base.
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f ../docker-compose.test.yml)
SERVIDOR=postgresql://dev_user:dev_password@localhost:5433
PLANTILLA=flywise_plantilla
BASE=flywise_test

# psql corre dentro del contenedor: no hace falta instalarlo en el host.
sql() {
  "${COMPOSE[@]}" exec -T -e PGOPTIONS='--client-min-messages=warning' postgres \
    psql -U dev_user -d postgres -v ON_ERROR_STOP=1 -qtAc "$1"
}

huella_esquema() {
  find prisma/contract.prisma prisma/migrations scripts/migrar-db.sh -type f | sort | xargs cat |
    sha256sum | cut -d' ' -f1
}

levantar() {
  "${COMPOSE[@]}" up -d --wait >/dev/null
}

asegurar_plantilla() {
  local esperada actual
  esperada=$(huella_esquema)
  actual=$(sql "select coalesce(shobj_description(oid, 'pg_database'), '') from pg_database where datname = '$PLANTILLA'")
  [[ "$actual" == "$esperada" ]] && return
  echo "Instalando el esquema en $PLANTILLA…"
  sql "drop database if exists $PLANTILLA"
  sql "create database $PLANTILLA"
  local salida
  if ! salida=$(bash scripts/migrar-db.sh "$SERVIDOR/$PLANTILLA" 2>&1); then
    echo "$salida" >&2
    exit 1
  fi
  sql "comment on database $PLANTILLA is '$esperada'"
}

reiniciar_datos() {
  sql "drop database if exists $BASE with (force)"
  sql "create database $BASE template $PLANTILLA"
  "${COMPOSE[@]}" exec -T redis redis-cli flushall >/dev/null
}

preparar() {
  levantar
  asegurar_plantilla
  reiniciar_datos
}

case "${1:-}" in
  levantar)
    preparar
    echo "Entorno listo: FLYWISE_TEST_DATABASE_URL=$SERVIDOR/$BASE REDIS_PORT=6380"
    ;;
  e2e)
    shift
    preparar
    export FLYWISE_TEST_DATABASE_URL="$SERVIDOR/$BASE" REDIS_HOST=localhost REDIS_PORT=6380
    npm run test:e2e -- "$@"
    ;;
  detener)
    "${COMPOSE[@]}" down -v
    ;;
  *)
    echo "Uso: $0 {levantar|e2e [filtros de jest]|detener}" >&2
    exit 1
    ;;
esac
