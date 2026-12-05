#!/usr/bin/env bash
# Instala el esquema completo en una base vacía: extensiones, contrato y restricciones.
# Uso: npm run db:instalar [-- <url>]  (por defecto, DATABASE_URL de .env)
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${1:-}" && -f .env ]]; then set -a; source .env; set +a; fi
URL="${1:-${DATABASE_URL:?Definí DATABASE_URL o pasá la URL como argumento}}"
URL_PSQL="${URL%%\?*}" # psql no admite ?schema=public
psql "$URL_PSQL" -v ON_ERROR_STOP=1 -q -f prisma/extensiones.sql
npx prisma contract emit
npx prisma db init --db "$URL"
psql "$URL_PSQL" -v ON_ERROR_STOP=1 -q -f prisma/restricciones.sql
npx prisma db verify --db "$URL"
