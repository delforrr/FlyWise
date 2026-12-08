import ParametrosAnac, { type ParametrosAnac as ParamsAnac } from '~/shared/components/servicio/ParametrosAnac.vue';
import type { DefinicionProveedor } from '~/shared/types/configuracionServicio';

const MENSUAL = ['monthly', 'custom'] as const;

export const ANAC: DefinicionProveedor = {
  id: 'ANAC',
  etiqueta: 'ANAC · Actividad aeroportuaria',
  descripcion: 'Movimientos mensuales por aeropuerto, operador y clasificación.',
  frecuencias: MENSUAL,
  paso: { titulo: 'Ficha de origen', componente: ParametrosAnac },
  parametrosIniciales: () => ({ fichaUrl: '' } satisfies ParamsAnac),
  validar: (parametros): Record<string, string> =>
    ((parametros as unknown as ParamsAnac).fichaUrl.trim() ? {} : { fichaUrl: 'Este dato es obligatorio.' }),
};

/** El libro XLSX es fijo por producto: no hay parámetros que editar, solo identidad y programación. */
export const EUROCONTROL: DefinicionProveedor = {
  id: 'EUROCONTROL',
  etiqueta: 'EUROCONTROL · Puntualidad',
  descripcion: 'Puntualidad publicada por red, país y aeropuerto.',
  frecuencias: MENSUAL,
  parametrosIniciales: () => ({}),
  validar: () => ({}),
};
