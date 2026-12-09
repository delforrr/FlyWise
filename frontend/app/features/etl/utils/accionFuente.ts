import type { ProcesoEtl } from '../types/etl';

export type AccionFuente = 'cargar' | 'descartes' | 'historial' | 'editar' | 'duplicar' | 'alternar' | 'eliminar';

export interface AccionPrincipal {
  tipo: 'cargar' | 'descartes';
  etiqueta: string;
  icono: string;
  deshabilitada?: boolean;
}

/** La única acción visible de cada fila: la que resuelve su estado actual. */
export function accionPrincipal(proceso: ProcesoEtl): AccionPrincipal {
  const archivo = proceso.conexion?.tipoFuente === 'archivo';
  const icono = archivo ? 'i-lucide-upload' : 'i-lucide-play';
  if (proceso.estado === 'running') return { tipo: 'cargar', etiqueta: 'En curso', icono, deshabilitada: true };
  if (proceso.estado === 'advertencia') return { tipo: 'descartes', etiqueta: 'Ver descartes', icono: 'i-lucide-file-text' };
  if (proceso.estado === 'error') return { tipo: 'cargar', etiqueta: 'Reintentar', icono: 'i-lucide-rotate-cw' };
  const etiqueta = proceso.operacion ? 'Cargar mes' : archivo ? 'Subir archivo' : 'Cargar';
  return { tipo: 'cargar', etiqueta, icono };
}

/** Ficha con historial y configuración de un proceso. */
export const rutaFicha = (proceso: ProcesoEtl) => `/admin/fuentes/${proceso.id}`;

/** BTS y OAG abren además sus datos publicados y pendientes, que son por proveedor. */
export const rutaDatos = (proceso: ProcesoEtl) =>
  proceso.operacion ? `/admin/fuentes/${proceso.operacion.proveedor.toLowerCase()}` : rutaFicha(proceso);
