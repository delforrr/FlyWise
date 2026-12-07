# FlyWise — Guía para Agentes y Desarrolladores

> **FlyWise** — Sistema de inteligencia de vuelos comerciales y exploración de rutas.
> _Stack:_ NestJS + Prisma 8 + PostgreSQL 16/PostGIS (backend) · Nuxt 4 + Nuxt UI v4 + Tailwind v4 + MapLibre/Deck.gl (frontend) · Redis + BullMQ (ETL).

Esta guía es la única fuente de reglas para agentes y desarrolladores: flujo de trabajo, estándares de código, invariantes de arquitectura y la definición de terminado.

Material de referencia: diagramas en [docs/diagrams](docs/diagrams), el [contrato de Prisma](backend/prisma/contract.prisma) y el [README](README.md). Las specs y tickets anteriores se retiraron del árbol y quedan en el historial de git.

**Niveles de obligatoriedad:** **DEBE / NUNCA** indica un invariante que no se negocia; **DEBERÍA** indica la práctica por defecto, que puede romperse con una razón explícita (en el commit, el PR o un comentario).

---

## 1. Flujo de trabajo

### 1.1 Plan e implementación en la misma sesión

El trabajo no genera specs ni tickets: se planifica e implementa en la misma sesión.

1. **Explorar:** leer el código que se va a tocar y seguir los patrones existentes antes de introducir uno nuevo.
2. **Planificar:** para cambios de más de unos pocos archivos, o que afecten un contrato público (API, esquema, formato de job), presentar un plan breve en la sesión —objetivo, archivos afectados, riesgos y cómo se verificará— y acordarlo con el usuario antes de implementar. Los cambios pequeños y evidentes no necesitan plan.
3. **Implementar** en una rama de trabajo (ver 1.2), con commits atómicos a medida que se completa cada parte.
4. **Verificar** con el Quality Gate (sección 5) y reportar qué se verificó.

Las decisiones que deban perdurar van en el mensaje de commit (el porqué), en comentarios junto al código o en el README cuando cambian la instalación o la operación.

### 1.2 Ramas

- `main` y `develop` son ramas de integración: **NUNCA** se modifica código (`backend/`, `frontend/`) directamente sobre ellas. Crear primero una rama de trabajo:
  - `feature/<nombre>` — funcionalidad nueva.
  - `bugfix/<nombre>` — corrección de un error en desarrollo.
  - `hotfix/<nombre>` — corrección urgente sobre lo publicado.
  - `refactor/<nombre>` — deuda técnica o mejoras estructurales sin cambio de comportamiento.
  - `docs/<nombre>` / `test/<nombre>` / `chore/<nombre>` — documentación, pruebas o tooling.
- Los cambios exclusivamente documentales (`docs/`, `README.md`, `AGENTS.md`) pueden hacerse en `develop` si el usuario lo pide.
- Para trabajar en paralelo sin alterar la rama base: `git worktree add ../flywise-<nombre> -b feature/<nombre>`.

### 1.3 Commits

- Formato [Conventional Commits](https://www.conventionalcommits.org/) en español, con ámbito cuando aporte: `feat(etl): …`, `fix(map): …`, `refactor(rutas): …`, `test(e2e): …`, `docs(etl): …`.
- Un commit por cambio lógico, que compile y pase sus pruebas. No mezclar refactor y cambio de comportamiento en el mismo commit.
- El mensaje explica el **porqué** cuando no es evidente por el diff.
- No commitear secretos (`.env`), artefactos (`dist/`, `.nuxt/`, `coverage/`) ni archivos temporales.

### 1.4 Acciones que requieren confirmación del usuario

Pedir confirmación explícita en el chat antes de:

- `git push`, `git merge`, `git rebase` sobre ramas compartidas, abrir o cerrar PRs.
- Reescribir historia o descartar trabajo: `git reset --hard`, `git push --force`, `git clean -fd`, `git checkout -- .`, borrar ramas.
- Operaciones destructivas sobre la base de desarrollo (`flywise_db`) o sus volúmenes: `DROP`, `TRUNCATE`, `docker compose down -v`, recrear el esquema.
- Instalar, quitar o actualizar dependencias de forma mayor, o cambiar versiones fijadas (Prisma 8 está fijado a versiones RC del lockfile).

**No requieren confirmación** (forman parte del trabajo normal): crear ramas y commits locales, ejecutar build, lint y tests, levantar los contenedores con `docker compose up -d`, iniciar servidores de desarrollo, y crear o destruir bases **descartables** de prueba (por ejemplo, la apuntada por `FLYWISE_TEST_DATABASE_URL`).

---

## 2. Estándares de código

### 2.1 Principios generales

- **Claridad antes que astucia.** Nombres que describan el resultado observable; funciones cortas con retornos tempranos; poco anidamiento.
- **Una responsabilidad por unidad.** Cada archivo agrupa código que cambia por el mismo motivo. Extraer cuando una pieza tenga nombre propio y pueda verificarse por su contrato, no por longitud mecánica.
- **Una fuente de verdad por dato o regla.** No duplicar invariantes entre capas; la regla de negocio vive en el backend.
- **Contratos desde el consumidor.** Interfaces pequeñas con las operaciones que el consumidor necesita y sus garantías (errores, orden, atomicidad). Reservar la abstracción para variaciones reales (YAGNI).
- **Cambios mínimos y enfocados.** No reformatear ni renombrar código ajeno a la tarea; las mejoras oportunistas van en un commit aparte.
- **Código muerto fuera.** Eliminar imports, ramas y archivos sin uso en lugar de comentarlos.

### 2.2 TypeScript

- Modo estricto. Evitar `any`: preferir `unknown` con estrechamiento, genéricos o tipos del contrato. Si un `any` o `@ts-expect-error` es inevitable, acompañarlo de un comentario que explique por qué.
- Preferir `@ts-expect-error` sobre `@ts-ignore`, y nunca usarlos para ocultar un error real.
- Sin promesas flotantes: `await` o `void` explícito.
- Validar en los bordes (HTTP, jobs, archivos, APIs externas) y confiar en los tipos dentro del sistema.
- Errores con contexto: lanzar excepciones específicas; no capturar para silenciar. Si se captura, registrar o traducir con información útil.

### 2.3 Comentarios y documentación

- Comentar el **porqué** (decisiones, restricciones, invariantes no obvios), no el qué.
- Al cambiar un comportamiento documentado (README, diagramas, documentación de API), actualizarlo en el mismo cambio.
- Los cambios de esquema que borran o transforman datos documentan su vuelta atrás en un comentario de la migración (`migration.ts`).

### 2.4 Seguridad

- **NUNCA** interpolar entrada externa en SQL: usar el cliente tipado de Prisma o `prisma.$queryRaw` con plantillas parametrizadas. `$queryRawUnsafe` / `$executeRawUnsafe` solo con fragmentos constantes del código, nunca con datos de entrada.
- Todo endpoint tipa `@Param`, `@Query` y `@Body` con DTOs de `class-validator`/`class-transformer`. El pipe global `crearValidationPipe()` (`src/common/validacion`: `whitelist`, `forbidNonWhitelisted`, `transform` y errores por campo) permanece activo en `main.ts`.
- Endpoints administrativos protegidos con `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(...)`. `RolesGuard` falla cerrado si la ruta no declara roles. ETL y cargas de archivos son solo `ADMIN`.
- Secretos únicamente en variables de entorno; nunca en código, logs, fixtures ni mensajes de error.
- No registrar datos personales ni tokens en logs.

---

## 3. Invariantes de arquitectura

### 3.1 Backend (NestJS)

- Organización por módulo dueño; `common` solo para utilidades transversales con consumidores reales. Al mover archivos, comprobar imports, exports de los módulos Nest, fixtures y arranque.
- Capas: controllers traducen HTTP, workers traducen jobs, casos de uso coordinan, adaptadores ejecutan I/O. El dominio depende de contratos propios; adaptadores e infraestructura los implementan y los módulos Nest los enlazan.
- Estructura de `src/` por naturaleza del dato:
  - `catalogo/`: entidades sin movimiento (aerolíneas, aeropuertos, países, rutas) y su `dominio/`.
  - `operaciones/`: hechos con movimiento que combinan fuentes (`vuelos/`, `otp/`) y su `dominio/`.
  - `ingesta/`: mecánica genérica de ejecución (puertos en `aplicacion/`, `servicios/`, `procesos/`).
  - `proveedores/<fuente>/`: una carpeta por fuente externa, con su `adaptador/` puro y su módulo Nest; un dato de una sola fuente (actividad ANAC, indicadores EUROCONTROL) lo consulta su proveedor.
  - `acceso/` (autenticación y usuarios), `infraestructura/` (postgres, redis, cache, salud), `common/` y `config/`.
- Dirección de dependencias: `proveedores → ingesta → operaciones, catalogo → common, infraestructura`. `ingesta` no conoce a los proveedores: estos se registran en `RegistroEjecutores` (Strategy) y `ingesta` solo importa `proveedores/comun`; todas las fuentes ejecutan su intento con el `CicloEjecucion` común. Las interfaces viven junto a sus consumidores. `dominio/` y `aplicacion/` no importan framework, infraestructura ni transporte; `proveedores/*/adaptador` no importa persistencia, transporte ni otros grupos (salvo `dominio/` e `ingesta/aplicacion`); `common` no depende de grupos de negocio ni de infraestructura. `eslint.config.mjs` y `src/limites-imports.spec.ts` verifican estos límites y la ausencia de ciclos; el mismo `eslint.config.mjs` acota la complejidad (`complexity`, `max-depth`, `max-params`, `max-lines-per-function`, `max-lines`) y no admite deuda nueva fuera de `DEUDA_COMPLEJIDAD`.
- El dominio (elegibilidad, cálculo OTP-15, autoridad de publicación) vive en TypeScript. PostgreSQL aporta integridad estructural, transacciones y operaciones PostGIS. Usar Prisma tipado cuando pueda expresar la operación.
- Las escrituras que deben confirmarse juntas van en una transacción (`prisma.$transaction`), y queda explícito qué adaptador la abre.
- Errores HTTP con excepciones nativas de Nest (`NotFoundException`, `BadRequestException`, `ConflictException`, `UnauthorizedException`).

### 3.2 Datos y PostGIS

- Coordenadas en **SRID 4326** (WGS 84). Proximidad y distancias ortodrómicas con funciones PostGIS (`ST_DWithin`, `ST_DistanceSphere`), no calculadas a mano.
- La clave de agregación OTP-15 es `(originId, destinationId, airlineId, period)`; las consultas analíticas se respaldan con índices compuestos.
- **Esquema:** el contrato de Prisma 8 ([contract.prisma](backend/prisma/contract.prisma)) es la fuente de verdad y los cambios se aplican con sus migraciones (`backend/prisma/migrations/`). **NUNCA** SQL a mano, `db update` ni `db sign` sobre una base con datos. Para cambiar el esquema, desde `backend/`:
  1. Editar `contract.prisma`.
  2. `npm run db:migracion -- <nombre>` y revisar el SQL generado. Lo que el contrato no expresa se agrega en `migration.ts` con `rawSql`, y se regenera con `node <carpeta>/migration.ts`.
  3. `npm run db:migrar` y commitear contrato, migración y `snapshots/` junto con el código.
  - Una migración ya integrada en `develop` **NUNCA** se edita: se agrega otra.
  - **DEBERÍA** ser compatible con la versión anterior: agregar primero y borrar o renombrar en una entrega posterior.
  - Si dos ramas crearon migraciones, al integrar se borra la propia y se vuelve a generar (`src/migraciones.spec.ts` lo detecta).

### 3.3 ETL (BullMQ, RNF-04)

- **NUNCA** cargar datasets completos en memoria (`fs.readFileSync`, arrays sin paginar). Procesar con **streams** y en lotes de 1.000–5.000 filas dentro de workers de BullMQ.
- Jobs idempotentes: reintentar un job no debe duplicar datos.
- Reintentos con backoff exponencial en operaciones de red (p. ej. `attempts: 3, backoff: { type: 'exponential', delay: 2000 }`).
- Registrar filas procesadas, descartadas y duración de cada ejecución.
- Tras una carga masiva, refrescar la caché de Redis afectada.

```typescript
// Evitar: carga el archivo entero en memoria
const rows = parse(fs.readFileSync(filePath, 'utf-8'));

// Preferir: stream + lotes
fs.createReadStream(filePath)
  .pipe(csv())
  .on('data', (row) => batch.push(row));
```

### 3.4 Frontend (Nuxt 4)

- `<script setup lang="ts">` exclusivamente. Página compone, componente presenta (props y eventos tipados), composable coordina estado y llamadas API, service traduce el contrato HTTP.
- Capas por feature (`app/features/<feature>/`): `services/` exporta `createXService(request: BackendRequest)` en TypeScript puro, sin imports de Vue ni Nuxt; el composable lo instancia con `createXService(useBackendRequest())`. Componentes y páginas **NUNCA** usan `$fetch` ni `useBackendRequest`. Ningún `.vue`/`.ts` de `app/` supera 400 líneas. `npm run check:arquitectura` controla estas tres reglas.
- Las reglas de negocio, agregaciones de puntualidad y cálculos geoespaciales de dominio vienen del backend; el frontend las presenta.
- Usar primitivas de **Nuxt UI v4** antes de construir HTML/CSS a mano: `UModal` (no `<Teleport>` manual), `UCard`, `UEmpty`, `UBadge` (colores `success`, `warning`, `error`, `info`, `neutral`), `UProgress`, `UCollapsible`, `UInput`, `USelect`, `URadioGroup`, `UCheckbox`, `UButton`, `UAuthForm` y `useToast()`. Íconos con `<UIcon name="i-lucide-<nombre>" />`.
- Estado compartido en SSR con `useState<T>('key', () => valor)`; valores derivados con `computed` y efectos reactivos solo para sincronizar con sistemas externos; limpiar timers y suscripciones en `onUnmounted()`.
- Reutilizar los tipos del contrato de API y los composables existentes; promover código a `shared/` solo cuando tenga consumidores reales. Al mover archivos, revisar autoimports, rutas y pruebas.
- **SSR:** MapLibre, Deck.gl y cualquier contexto WebGL se crean solo en el cliente (`<ClientOnly>` u `onMounted()`).
- **Rendimiento (RNF-02):** objetivo de 60 FPS; actualizar `data` de las capas en lugar de recrearlas en cada render.
- **Arcos OTP-15** con `ArcLayer`: verde `> 85%`, amarillo `60–85%`, rojo `< 60%`.
- **Tailwind v4:** NUNCA crear `tailwind.config.*`; la personalización vive en CSS (`app/app.css`) con `@import "tailwindcss"` y `@theme`.
- Cubrir los estados de carga, vacío, error y éxito, y la navegación por teclado cuando cambie la interacción.

---

## 4. Pruebas

- Todo cambio de comportamiento viene con pruebas que lo cubran; todo bug corregido, con una prueba que lo habría detectado.
- Probar el comportamiento observable a través del contrato público, no detalles de implementación.
- Pruebas deterministas: sin dependencias de hora real, orden de ejecución ni red externa (usar fixtures en `backend/test/fixtures` y helpers de `backend/test/helpers`).
- **Unitarias** (`npm test`): rápidas, sin infraestructura.
- **E2E backend**: correr con `npm run test:e2e:entorno` (en `backend/`), que usa el entorno aislado de `docker-compose.test.yml` (base y Redis propios, recreados en cada corrida). Nunca corren contra `flywise_db`; `npm run test:e2e` a secas exige `FLYWISE_TEST_DATABASE_URL` apuntando a una base descartable.
- Para depurar se puede ejecutar un subconjunto (`npm test -- <patrón>`), pero la verificación final corre la suite completa.
- No borrar, saltar (`.skip`) ni debilitar una prueba para que pase. Si una prueba es incorrecta, corregirla y explicar por qué en el commit.
- Los cambios visibles en el frontend se verifican además en el navegador (consola sin errores ni advertencias de hidratación).

---

## 5. Definición de terminado (Quality Gate)

Antes de dar por terminada una tarea, ejecutar lo que corresponda a lo tocado:

| Área | Comandos (desde la raíz) |
| --- | --- |
| Backend | `npm --prefix backend run build` · `npm --prefix backend run lint` (0 errores, 0 warnings) · `npm --prefix backend test` |
| Backend (datos, ETL, endpoints) | además `npm --prefix backend run test:e2e:entorno` (acepta archivos como filtro) |
| Frontend | `npm --prefix frontend run build` · `npm --prefix frontend run lint` (0 errores, 0 warnings) · `npm --prefix frontend run typecheck` · `npm --prefix frontend run check:arquitectura` · `npm --prefix frontend test` |
| Solo documentación | revisar enlaces y formato |

Además:

1. Sin `any` ni supresiones de tipos nuevas sin justificar.
2. `git status` limpio de archivos temporales (`.bak`, logs, salidas de depuración).
3. Documentación actualizada si cambió un contrato o un procedimiento.
4. Al informar, decir qué se verificó y qué no (por ejemplo, e2e no ejecutadas por falta de base descartable). Si algo falla, reportarlo con su salida en lugar de darlo por terminado.
