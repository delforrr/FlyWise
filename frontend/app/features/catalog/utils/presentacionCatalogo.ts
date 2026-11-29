import { esAeropuerto, esRuta, type RegistroCatalogo } from '../types/catalogo';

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
export function nombreRegistro(registro: RegistroCatalogo) {
  return esRuta(registro)
    ? `${registro.origen.iata ?? registro.origen.nombre} → ${registro.destino.iata ?? registro.destino.nombre}`
    : registro.nombre;
}

/** Línea secundaria del listado: país del registro o, si no tiene, su fuente. */
export function detalleRegistro(registro: RegistroCatalogo) {
  if (esRuta(registro)) return registro.fuente ?? '';
  return (esAeropuerto(registro) ? registro.nombrePais : registro.pais) ?? registro.fuente ?? '';
}

/** Por qué un registro no se puede editar; vacío si se puede. Espeja las reglas del backend. */
export function motivoSinEdicion(registro: RegistroCatalogo) {
  if (registro.archivadoEn) return 'Está archivado.';
  if (esRuta(registro) && registro.ofertas.length)
    return 'Tiene ofertas, así que sus aeropuertos no se pueden cambiar. Editá sus ofertas.';
  return '';
}
