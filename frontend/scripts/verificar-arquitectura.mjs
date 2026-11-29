// Control de las reglas de capas del frontend (AGENTS.md §3.4). Sale con código 1 si alguna se rompe.
//   1. Ningún .vue/.ts de app/ supera MAX_LINEAS.
//   2. Componentes y páginas no hablan con HTTP: sin $fetch ni useBackendRequest (eso es de los composables).
//   3. Los services son TypeScript puro: sin imports de Vue ni de Nuxt, y sin $fetch (reciben `request`).
//   4. Una feature no importa de otra (salvo auth, la sesión): lo compartido vive en shared/.
//   5. Los composables instancian los services solo con useBackendRequest(): create*Service(useBackendRequest()).
import { readdirSync, readFileSync } from "node:fs";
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

const fallas = [];
for (const archivo of archivos(app)) {
  const ruta = relative(raiz, archivo).split(sep).join("/");
  const codigo = readFileSync(archivo, "utf8");
  for (const regla of reglas) if (regla.aplica(ruta) && !excepcionAuth(ruta, regla.nombre) && regla.falla(codigo, ruta)) fallas.push(`${ruta}: ${regla.nombre}`);
}

if (fallas.length) {
  console.error(`Reglas de arquitectura rotas (${fallas.length}):\n${fallas.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("Arquitectura del frontend: sin violaciones.");
