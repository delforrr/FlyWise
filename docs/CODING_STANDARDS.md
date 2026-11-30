# Estándares de revisión

Las reglas vigentes viven en [AGENTS.md](../AGENTS.md): estándares de código (sección 2), invariantes de arquitectura (sección 3), pruebas (sección 4) y Quality Gate (sección 5).

Checklist de revisión para módulos migrados:

- Dominio (`entities/*/domain`, `metrics/{domain,application}`, `ingestion/application`) sin Nest, Prisma, colas, DTOs ni adaptadores.
- `adapters` sin persistencia, transporte ni imports de otros módulos; `common` sin módulos de negocio.
- Puertos junto al consumidor; implementaciones en `adapters` o `infrastructure`; composición en los módulos Nest.
- `npm --prefix backend test` (incluye `src/limites-imports.spec.ts`) y `npm --prefix backend run lint` en cero.
- Sin código muerto, `any` ni supresiones injustificadas.
