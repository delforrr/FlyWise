import ParametrosBts, { type ParametrosBts as ParamsBts } from '../components/proveedores/ParametrosBts.vue';
import ParametrosOag, { type ParametrosOag as ParamsOag } from '../components/proveedores/ParametrosOag.vue';
import type { DefinicionProveedor, ParametrosServicio } from '~/shared/types/configuracionServicio';

const OBLIGATORIO = 'Este dato es obligatorio.';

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

/** Proveedores de operaciones que se pueden dar de alta desde Servicios. */
export const PROVEEDORES_OPERACIONES = [OAG, BTS] as const;
