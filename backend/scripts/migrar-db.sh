#!/usr/bin/env bash
# Lleva una base (vacía o ya instalada) al esquema actual aplicando las migraciones pendientes.
# Se puede repetir: lo ya aplicado queda registrado en la propia base.
# Uso: npm run db:migrar [-- <url>]  (por defecto, DATABASE_URL de .env)
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${1:-}" && -f .env ]]; then set -a; source .env; set +a; fi
URL="${1:-${DATABASE_URL:?Definí DATABASE_URL o pasá la URL como argumento}}"
npx prisma contract emit
npx prisma db migrate --db "$URL"
npx prisma db verify --db "$URL"
