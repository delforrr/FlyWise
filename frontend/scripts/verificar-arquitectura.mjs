// Control de las reglas de capas del frontend (AGENTS.md §3.4). Sale con código 1 si alguna se rompe.
//   1. Ningún .vue/.ts de app/ supera MAX_LINEAS.
//   2. Componentes y páginas no hablan con HTTP: sin $fetch ni useBackendRequest (eso es de los composables).
//   3. Los services son TypeScript puro: sin imports de Vue ni de Nuxt.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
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
];

const fallas = [];
for (const archivo of archivos(app)) {
  const ruta = relative(raiz, archivo).split(sep).join("/");
  const codigo = readFileSync(archivo, "utf8");
  for (const regla of reglas) if (regla.aplica(ruta) && regla.falla(codigo)) fallas.push(`${ruta}: ${regla.nombre}`);
}

if (fallas.length) {
  console.error(`Reglas de arquitectura rotas (${fallas.length}):\n${fallas.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("Arquitectura del frontend: sin violaciones.");
