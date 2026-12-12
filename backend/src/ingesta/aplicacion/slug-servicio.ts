/**
 * Slugs de las páginas de proveedor de la administración (`/admin/fuentes/<slug>`): un servicio
 * creado por el usuario no los toma, para que su URL no quede tapada por la del proveedor.
 */
const SLUGS_RESERVADOS = new Set(['anac', 'eurocontrol', 'bts', 'oag']);
const SLUG_POR_DEFECTO = 'fuente';
const LARGO_MAXIMO = 60;

/** Slug base de un nombre: minúsculas ASCII, sin tildes y con guiones entre palabras. */
export function slugDeNombre(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, LARGO_MAXIMO)
    .replace(/^-+|-+$/g, '');
  return base || SLUG_POR_DEFECTO;
}

/** El primer slug libre: la base o, si está ocupada o reservada, `base-2`, `base-3`… */
export function slugLibre(base: string, ocupados: ReadonlySet<string>): string {
  const libre = (slug: string) =>
    !ocupados.has(slug) && !SLUGS_RESERVADOS.has(slug);
  if (libre(base)) return base;
  let sufijo = 2;
  while (!libre(`${base}-${sufijo}`)) sufijo += 1;
  return `${base}-${sufijo}`;
}
