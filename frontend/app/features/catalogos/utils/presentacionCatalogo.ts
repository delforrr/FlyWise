import type { RecursoCatalogo, RegistroCatalogo } from '../schemas/catalogos';

export const OPCIONES_ESTADO_CATALOGO = [
  { label: 'Vigentes', value: 'vigentes' },
  { label: 'Archivados', value: 'archivados' },
  { label: 'Todos', value: 'todos' },
];

export const OPCIONES_OFERTAS_RUTA = [
  { label: 'Con y sin ofertas', value: 'todas' },
  { label: 'Con ofertas', value: 'con' },
  { label: 'Sin ofertas', value: 'sin' },
] as const;

/** Nombre legible de un registro; una ruta se nombra por sus extremos. */
export function nombreRegistro(recurso: RecursoCatalogo, registro: RegistroCatalogo) {
  return recurso === 'rutas'
    ? `${registro.origen?.iata ?? registro.origen?.nombre} → ${registro.destino?.iata ?? registro.destino?.nombre}`
    : (registro.nombre ?? registro.id);
}

/** Línea secundaria del listado: país del registro o, si no tiene, su fuente. */
export function detalleRegistro(registro: RegistroCatalogo) {
  return registro.nombrePais ?? registro.pais ?? registro.fuente ?? '';
}

/** Por qué un registro no se puede editar; vacío si se puede. Espeja las reglas del backend. */
export function motivoSinEdicion(recurso: RecursoCatalogo, registro: RegistroCatalogo) {
  if (registro.archivadoEn) return 'Está archivado.';
  if (recurso === 'rutas' && registro.ofertas?.length)
    return 'Tiene ofertas, así que sus aeropuertos no se pueden cambiar. Editá sus ofertas.';
  return '';
}
