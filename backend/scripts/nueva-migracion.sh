#!/usr/bin/env bash
# Genera la migración de los cambios hechos en prisma/contract.prisma, partiendo de la última.
# Uso: npm run db:migracion -- <nombre>
set -euo pipefail
cd "$(dirname "$0")/.."
NOMBRE="${1:?Uso: npm run db:migracion -- <nombre>}"
# Las carpetas empiezan con la fecha, así que la última en orden alfabético es la más nueva.
ULTIMA=$(ls -d prisma/migrations/app/2*/ | sort | tail -n 1)
DESDE=$(node -p "require('./${ULTIMA}migration.json').to")
npx prisma contract emit
npx prisma migration plan --from "$DESDE" --name "$NOMBRE"
