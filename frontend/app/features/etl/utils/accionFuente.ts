import type { ProcesoEtl } from '../types/etl';

export type AccionFuente = 'cargar' | 'descartes' | 'historial' | 'editar' | 'duplicar' | 'alternar' | 'eliminar' | 'avance';

export interface AccionPrincipal {
  tipo: 'cargar' | 'descartes' | 'avance';
  etiqueta: string;
  icono: string;
}

/** La única acción visible de cada fila: la que resuelve su estado actual. */
export function accionPrincipal(proceso: ProcesoEtl): AccionPrincipal {
  const archivo = proceso.conexion?.tipoFuente === 'archivo';
  const icono = archivo ? 'i-lucide-upload' : 'i-lucide-play';
  if (proceso.estado === 'running') return { tipo: 'avance', etiqueta: 'Ver avance', icono: 'i-lucide-activity' };
  if (proceso.estado === 'espera') return { tipo: 'avance', etiqueta: 'Ver espera', icono: 'i-lucide-hourglass' };
  if (proceso.estado === 'advertencia') return { tipo: 'descartes', etiqueta: 'Ver descartes', icono: 'i-lucide-file-text' };
  if (proceso.estado === 'error') return { tipo: 'cargar', etiqueta: 'Reintentar', icono: 'i-lucide-rotate-cw' };
  const etiqueta = proceso.operacion ? 'Cargar mes' : archivo ? 'Subir archivo' : 'Cargar';
  return { tipo: 'cargar', etiqueta, icono };
}

/** Slug de la página de un proveedor de operaciones: `ANAC_BRASIL` → `anac-brasil`. */
const slugProveedor = (proveedor: string) => proveedor.toLowerCase().replaceAll('_', '-');

/** Página de la fuente: la del proveedor de operaciones, que agrupa sus datos y cargas; si no, la propia. */
export const rutaFuente = (proceso: Pick<ProcesoEtl, 'slug' | 'operacion'>) =>
  `/admin/fuentes/${proceso.operacion ? slugProveedor(proceso.operacion.proveedor) : proceso.slug}`;

/**
 * Dónde se ven las cargas de la fuente. En una fuente de catálogo, el historial plegable; en BTS y OAG,
 * su página: la carga en curso ya se ve arriba y lleva al historial.
 */
export const rutaHistorial = (proceso: Pick<ProcesoEtl, 'slug' | 'operacion'>) =>
  proceso.operacion ? rutaFuente(proceso) : `${rutaFuente(proceso)}#historial`;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Qué mostrar en `/admin/fuentes/<slug>`: la fuente, o adónde redirigir cuando la URL es la vieja
 * (con el id) o la de un servicio de BTS u OAG, que se ve en la página de su proveedor.
 */
export function resolverFuente<T extends Pick<ProcesoEtl, 'id' | 'slug' | 'operacion'>>(
  procesos: readonly T[],
  slug: string,
): { proceso: T } | { redirigir: string } | null {
  const proceso = procesos.find((p) => p.slug === slug) ?? (UUID.test(slug) ? procesos.find((p) => p.id === slug) : undefined);
  if (!proceso) return null;
  const ruta = rutaFuente(proceso);
  return ruta === `/admin/fuentes/${slug}` ? { proceso } : { redirigir: ruta };
}
