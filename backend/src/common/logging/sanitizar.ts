/**
 * Todo lo que llega al log pasa por aquí: los errores de la base y de las fuentes
 * externas arrastran consultas, cuerpos JSON y credenciales en su mensaje.
 */
const LARGO_MAXIMO = 500;
const MARCOS_MAXIMOS = 8;
const CLAVE_SENSIBLE =
  /pass|contrasena|token|secret|authorization|cookie|key$/i;

const REGLAS: [RegExp, string][] = [
  [
    /\b(select\s[\s\S]*?\sfrom\s|insert\s+into\s|update\s+\S+\s+set\s|delete\s+from\s|with\s+\S+\s+as\s*\()[\s\S]*/gi,
    '[SQL omitido]',
  ],
  [/(\{\s*"|\[\s*[{["])[\s\S]*[}\]]/g, '[JSON omitido]'],
  [/\bBearer\s+\S+/gi, 'Bearer [oculto]'],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/(\w+:\/\/)[^/\s@]+@/g, '$1[oculto]@'],
  [/(\w+:\/\/[^\s?]+)\?\S+/g, '$1?[oculto]'],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]'],
  [/\b(password|contrasena|token|secret|api_?key)=\S+/gi, '$1=[oculto]'],
  // Detalle de PostgreSQL: «Key (columna)=(valor) already exists».
  [/\)=\([^)]*\)/g, ')=([oculto])'],
];

export function sanitizar(texto: string) {
  const limpio = REGLAS.reduce(
    (actual, [patron, reemplazo]) => actual.replace(patron, reemplazo),
    texto,
  )
    .replace(/\s*[\r\n]+\s*/g, ' ')
    .trim();
  return limpio.length > LARGO_MAXIMO
    ? `${limpio.slice(0, LARGO_MAXIMO)}…`
    : limpio;
}

/** Clase, código y mensaje del error, sin sus propiedades adjuntas. */
export function describirError(error: unknown): string {
  if (!(error instanceof Error)) return sanitizar(String(error));
  const { code, sqlState } = error as { code?: unknown; sqlState?: unknown };
  const codigo = [code, sqlState].filter((v) => typeof v === 'string');
  const sufijo = codigo.length ? ` (${codigo.join(', ')})` : '';
  return `${error.name}${sufijo}: ${sanitizar(error.message)}`;
}

/** Solo las líneas «at …»: el encabezado de la traza repite el mensaje crudo. */
export function marcosDe(traza: string) {
  const marcos = traza.split('\n').filter((linea) => /^\s+at /.test(linea));
  return marcos.length ? marcos.slice(0, MARCOS_MAXIMOS).join('\n') : undefined;
}

/** Reduce cualquier valor registrado a una línea segura; lo anidado se omite. */
export function aTexto(valor: unknown): string {
  if (typeof valor === 'string') return sanitizar(valor);
  if (valor instanceof Error) return describirError(valor);
  if (Array.isArray(valor)) return `[${valor.length} elementos]`;
  if (typeof valor !== 'object' || valor === null) return String(valor);
  return Object.entries(valor)
    .filter(([, v]) => v === null || typeof v !== 'object')
    .map(
      ([clave, v]) =>
        `${clave}=${CLAVE_SENSIBLE.test(clave) ? '[oculto]' : sanitizar(String(v))}`,
    )
    .join(' ');
}
