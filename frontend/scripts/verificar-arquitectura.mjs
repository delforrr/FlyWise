// Control de las reglas de capas del frontend (AGENTS.md §3.4). Sale con código 1 si alguna se rompe.
//   1. Ningún .vue/.ts de app/ supera MAX_LINEAS.
//   2. Componentes y páginas no hablan con HTTP: sin $fetch ni useBackendRequest (eso es de los composables).
//   3. Los services son TypeScript puro: sin imports de Vue ni de Nuxt, y sin $fetch (reciben `request`).
//   4. Una feature no importa de otra (salvo auth, la sesión): lo compartido vive en shared/.
//   5. Los composables instancian los services solo con useBackendRequest(): create*Service(useBackendRequest()).
//   6. MapLibre y Deck.gl en tiempo de ejecución solo llegan a componentes .client.vue (y plugins .client):
//      cualquier otro punto de entrada los mete en el bundle del servidor (AGENTS.md §3.4, SSR).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_LINEAS = 400;
const raiz = fileURLToPath(new URL("..", import.meta.url));
const app = join(raiz, "app");

function* archivos(directorio) {
  for (const entrada of readdirSync(directorio, { withFileTypes: true })) {
    const ruta = join(directorio, entrada.name);
    if (entrada.isDirectory()) yield* archivos(ruta);
    else if (/\.(vue|ts)$/.test(entrada.name)) yield ruta;
  }
}

/** Quita comentarios para que una mención en prosa no cuente como uso. */
const sinComentarios = (codigo) => codigo.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1").replace(/<!--[\s\S]*?-->/g, "");

/** Feature a la que pertenece una ruta (relativa a la raíz del frontend), o null si no está en una. */
const featureDe = (ruta) => /^app\/features\/([^/]+)\//.exec(ruta)?.[1] ?? null;

// auth es la sesión que toda la app consume (useBackendRequest ya depende de ella): las demás features pueden importarla.
const FEATURES_BASE = new Set(["auth"]);

/** Features ajenas importadas por un archivo, con alias (~/features/x) o rutas relativas. */
function featuresImportadas(ruta, codigo) {
  const propia = featureDe(ruta);
  const ajenas = new Set();
  for (const coincidencia of sinComentarios(codigo).matchAll(/\bfrom\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']/g)) {
    const especificador = coincidencia[1] ?? coincidencia[2];
    const destino = /^(~|~~\/app|@)\/features\//.test(especificador)
      ? especificador.replace(/^(~|~~\/app|@)\//, "app/")
      : especificador.startsWith(".")
        ? relative(raiz, resolve(dirname(join(raiz, ruta)), especificador)).split(sep).join("/")
        : "";
    const otra = featureDe(`${destino}/`);    if (otra && otra !== propia && !FEATURES_BASE.has(otra)) ajenas.add(otra);
  }
  return [...ajenas];
}

// useBackendRequest depende de useAuth, así que el servicio de sesión y el de usuarios (que renueva el JWT
// por su cuenta con authenticatedRequest) reciben su fetch inyectado en lugar de un BackendRequest.
const EXCEPCION_AUTH = new Set(["app/features/auth/services/authService.ts", "app/features/auth/services/userService.ts", "app/features/auth/composables/useUsers.ts"]);
const excepcionAuth = (ruta, regla) => EXCEPCION_AUTH.has(ruta) && /\$fetch|create\*Service/.test(regla);

const reglas = [
  {
    nombre: `más de ${MAX_LINEAS} líneas`,
    aplica: () => true,
    falla: (codigo) => codigo.split(/\r?\n/).length > MAX_LINEAS,
  },
  {
    nombre: "HTTP en componente o página ($fetch / useBackendRequest)",
    aplica: (ruta) => /(^|\/)(components|pages)\//.test(ruta),
    falla: (codigo) => /\$fetch\s*[(<]|\buseBackendRequest\b/.test(sinComentarios(codigo)),
  },
  {
    nombre: "import de Vue o Nuxt en un service",
    aplica: (ruta) => /(^|\/)services\//.test(ruta),
    falla: (codigo) => /from\s+["'](vue|#imports|#app|nuxt\/app)["']/.test(codigo) || /\b(ref|computed|reactive|watch|useState)\s*\(/.test(sinComentarios(codigo)),
  },
  {
    nombre: "$fetch en un service (debe usar el `request` recibido)",
    aplica: (ruta) => /(^|\/)services\//.test(ruta),
    falla: (codigo) => /\$fetch\b/.test(sinComentarios(codigo)),
  },
  {
    nombre: "import de otra feature",
    aplica: (ruta) => featureDe(ruta) !== null,
    falla: (codigo, ruta) => featuresImportadas(ruta, codigo).length > 0,
  },
  {
    nombre: "create*Service(...) sin useBackendRequest() como argumento",
    aplica: (ruta) => /(^|\/)composables\//.test(ruta),
    falla: (codigo) => [...sinComentarios(codigo).matchAll(/\bcreate\w+Service\s*\(\s*([^)]{0,20})/g)].some(([, inicio]) => !inicio.startsWith("useBackendRequest(")),
  },
];

const fuentes = new Map();
for (const archivo of archivos(app)) fuentes.set(relative(raiz, archivo).split(sep).join("/"), readFileSync(archivo, "utf8"));

const fallas = [];
for (const [ruta, codigo] of fuentes) {
  for (const regla of reglas) if (regla.aplica(ruta) && !excepcionAuth(ruta, regla.nombre) && regla.falla(codigo, ruta)) fallas.push(`${ruta}: ${regla.nombre}`);
}

// --- Regla 6: módulos que cargan MapLibre o Deck.gl («motor del mapa») ---

/** Import con valores (no `import type`) de MapLibre o Deck.gl; la hoja de estilos no cuenta. */
const IMPORTA_MOTOR = /\bimport\s+(?!type\b)[^;]*?\bfrom\s+["'](?:maplibre-gl|@deck\.gl\/[^"']+)(?:\/[^"']*)?["']|\bimport\s*\(\s*["'](?:maplibre-gl|@deck\.gl)/;

/** Archivo de app/ al que apunta un especificador (alias ~, ~~/app, @ o relativo), o null. */
function resolverImport(desde, especificador) {
  const base = /^(~|~~\/app|@)\//.test(especificador)
    ? especificador.replace(/^(~|~~\/app|@)\//, "app/")
    : especificador.startsWith(".")
      ? relative(raiz, resolve(dirname(join(raiz, desde)), especificador)).split(sep).join("/")
      : null;
  if (!base) return null;
  return [base, `${base}.ts`, `${base}.vue`, `${base}/index.ts`].find((candidato) => fuentes.has(candidato) && existsSync(join(raiz, candidato))) ?? null;
}

/** Nombres exportados con valor: Nuxt los autoimporta desde composables/ y utils/. */
const exportados = (codigo) => [...codigo.matchAll(/\bexport\s+(?:async\s+)?(?:function\*?|const|let|class)\s+(\w+)/g)].map(([, nombre]) => nombre);

/** Dependencias de un archivo dentro de app/: imports explícitos y autoimports por nombre. */
function dependencias(ruta, codigo, autoimportables) {
  const limpio = sinComentarios(codigo);
  const deps = new Set();
  for (const [, a, b] of limpio.matchAll(/\bfrom\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']/g)) {
    const destino = resolverImport(ruta, a ?? b);
    if (destino) deps.add(destino);
  }
  for (const [nombre, origen] of autoimportables) if (origen !== ruta && new RegExp(`\\b${nombre}\\b`).test(limpio)) deps.add(origen);
  return deps;
}

const autoimportables = new Map();
for (const [ruta, codigo] of fuentes)
  if (/^app\/(features\/[^/]+|shared)\/(composables|utils)\//.test(ruta)) for (const nombre of exportados(codigo)) autoimportables.set(nombre, ruta);

const grafo = new Map([...fuentes].map(([ruta, codigo]) => [ruta, dependencias(ruta, codigo, autoimportables)]));
const motor = new Set([...fuentes].filter(([, codigo]) => IMPORTA_MOTOR.test(sinComentarios(codigo))).map(([ruta]) => ruta));
for (let cambio = true; cambio; ) {
  cambio = false;
  for (const [ruta, deps] of grafo) if (!motor.has(ruta) && [...deps].some((dep) => motor.has(dep))) motor.add(ruta), (cambio = true);
}

const esSoloCliente = (ruta) => /\.client\.(vue|ts)$/.test(ruta);
// Puntos de entrada que Nuxt también ejecuta en el servidor: componentes, páginas, layouts, plugins, middleware.
const esEntrada = (ruta) => ruta.endsWith(".vue") || /^app\/(plugins|middleware)\//.test(ruta);
for (const ruta of motor)
  if (esEntrada(ruta) && !esSoloCliente(ruta))
    fallas.push(`${ruta}: MapLibre/Deck.gl en el bundle del servidor (usar un .client.vue o, para estado y cámara, useMapaCompartido)`);

if (fallas.length) {
  console.error(`Reglas de arquitectura rotas (${fallas.length}):\n${fallas.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("Arquitectura del frontend: sin violaciones.");
