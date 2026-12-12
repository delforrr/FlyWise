# 0002. Prisma 8 fijado a versiones RC

**Estado:** aceptada.

## Contexto

La capa de datos usa Prisma 8, que todavía se publica como *release candidate*. El proyecto aprovecha lo que trae esa versión:

- **Contrato como fuente de verdad:** `backend/prisma/contract.prisma` describe entidades, enums, índices y relaciones, incluida la columna PostGIS `geography(Point,4326)`. `prisma contract emit` genera los tipos en `src/infraestructura/postgres/generated/`.
- **Consultas tipadas:** el cliente ORM (`tx.orm.public.*`) y el constructor de SQL (`tx.sql.public.*`) se derivan del contrato, así que un cambio de esquema rompe la compilación donde corresponde.
- **Migraciones versionadas:** `npm run db:migracion` genera cada paso con su `migration.ts` (donde se agrega con `rawSql` lo que el contrato no expresa) y una instantánea del contrato en `prisma/migrations/snapshots/`. `npm run db:migrar` las aplica y verifica la base.

Entre una RC y la siguiente pueden cambiar la API del cliente, el formato del contrato generado o el de las migraciones.

## Decisión

Las dos dependencias de Prisma se fijan a versiones exactas, sin rango (`^` o `~`):

- `@prisma/orm-postgres`: `8.0.0-rc.20`.
- `prisma` (CLI): `8.0.0-rc.27`.

El `package-lock.json` es parte de la decisión: `npm ci` en CI y en la imagen Docker instala exactamente esas versiones. Actualizarlas es un cambio propio, no un efecto de otra tarea, y pide confirmación según AGENTS.md (§1.4).

## Consecuencias

- **A favor:** build reproducible. El contrato generado, las instantáneas de las migraciones y el código compilan siempre contra la misma versión.
- **En contra:**
  - No se reciben correcciones de Prisma sin una actualización explícita.
  - Una RC puede tener errores que una versión estable ya no tendría.
  - La documentación pública de Prisma 8 es escasa y cambia entre versiones.
- **Para actualizar:**
  1. Subir ambas versiones en una rama propia.
  2. Correr `prisma contract emit` y verificar que el `storageHash` no cambie, o regenerar las migraciones según corresponda.
  3. Correr el Quality Gate completo, incluidas las e2e (`test:e2e:entorno`) y `src/migraciones.spec.ts`.
- **La migración `base`** reproduce el esquema que instalaban las versiones anteriores del proyecto: las bases ya existentes se migran sin recrearse.

## Dónde está en el código

- `backend/package.json` y `backend/package-lock.json`.
- `backend/prisma.config.ts`, `backend/prisma/contract.prisma` y `backend/prisma/migrations/`.
- AGENTS.md §3.2 (procedimiento para cambiar el esquema).
