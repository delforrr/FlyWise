import ParametrosAnac, { type ParametrosAnac as ParamsAnac } from '../components/proveedores/ParametrosAnac.vue';
import ParametrosBts, { type ParametrosBts as ParamsBts } from '../components/proveedores/ParametrosBts.vue';
import ParametrosOag, { type ParametrosOag as ParamsOag } from '../components/proveedores/ParametrosOag.vue';
import type { DefinicionProveedor, ParametrosServicio } from '../types/configuracionServicio';

const OBLIGATORIO = 'Este dato es obligatorio.';
const MENSUAL = ['monthly', 'custom'] as const;

/** Los parámetros llegan como `ParametrosServicio`; cada definición sabe qué forma tienen los suyos. */
const como = <T>(parametros: ParametrosServicio) => parametros as unknown as T;

export const OAG: DefinicionProveedor = {
  id: 'OAG',
  etiqueta: 'OAG · Operaciones por tramo',
  descripcion: 'Puntualidad de los tramos elegidos, por mes.',
  paso: { titulo: 'Tramos', componente: ParametrosOag },
  parametrosIniciales: () => ({ periodo: '', tramos: [{ id: 0 }] } satisfies ParamsOag),
  validar(parametros) {
    const { periodo, tramos } = como<ParamsOag>(parametros);
    const errores: Record<string, string> = {};
    if (!periodo) errores.periodo = OBLIGATORIO;
    if (!tramos.every(({ origenId, destinoId }) => origenId && destinoId && origenId !== destinoId))
      errores.tramos = 'Cada tramo necesita un origen y un destino distintos.';
    return errores;
  },
};

export const BTS: DefinicionProveedor = {
  id: 'BTS',
  etiqueta: 'BTS · Operaciones de EE. UU. por mes',
  descripcion: 'Operaciones publicadas por el BTS, por mes.',
  paso: { titulo: 'Período', componente: ParametrosBts },
  parametrosIniciales: () => ({ periodo: '' } satisfies ParamsBts),
  validar: (parametros): Record<string, string> => (como<ParamsBts>(parametros).periodo ? {} : { periodo: OBLIGATORIO }),
};

export const ANAC: DefinicionProveedor = {
  id: 'ANAC',
  etiqueta: 'ANAC · Actividad aeroportuaria',
  descripcion: 'Movimientos mensuales por aeropuerto, operador y clasificación.',
  frecuencias: MENSUAL,
  paso: { titulo: 'Ficha de origen', componente: ParametrosAnac },
  parametrosIniciales: () => ({ fichaUrl: '' } satisfies ParamsAnac),
  validar: (parametros): Record<string, string> => (como<ParamsAnac>(parametros).fichaUrl.trim() ? {} : { fichaUrl: OBLIGATORIO }),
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

/** Proveedores de operaciones que se pueden dar de alta desde Servicios. */
export const PROVEEDORES_OPERACIONES = [OAG, BTS] as const;
