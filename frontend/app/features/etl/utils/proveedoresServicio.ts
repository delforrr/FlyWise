import ParametrosOag, { type ParametrosOag as ParamsOag } from '../components/proveedores/ParametrosOag.vue';
import type { DefinicionProveedor, ParametrosServicio } from '~/shared/types/configuracionServicio';

/** Los parámetros llegan como `ParametrosServicio`; cada definición sabe qué forma tienen los suyos. */
const como = <T>(parametros: ParametrosServicio) => parametros as unknown as T;

export const OAG: DefinicionProveedor = {
  id: 'OAG',
  etiqueta: 'OAG · Operaciones por tramo',
  descripcion: 'Puntualidad de los tramos elegidos, por mes.',
  paso: { titulo: 'Tramos', componente: ParametrosOag },
  parametrosIniciales: () => ({ tramos: [{ id: 0 }] } satisfies ParamsOag),
  validar(parametros) {
    const { tramos } = como<ParamsOag>(parametros);
    const errores: Record<string, string> = {};
    if (!tramos.every(({ origenId, destinoId }) => origenId && destinoId && origenId !== destinoId))
      errores.tramos = 'Cada tramo necesita un origen y un destino distintos.';
    return errores;
  },
};

export const BTS: DefinicionProveedor = {
  id: 'BTS',
  etiqueta: 'BTS · Operaciones de EE. UU. por mes',
  descripcion: 'Operaciones publicadas por el BTS, por mes.',
  parametrosIniciales: () => ({}),
  validar: () => ({}),
};

/** Proveedores de operaciones que se pueden dar de alta desde Servicios. */
export const PROVEEDORES_OPERACIONES = [OAG, BTS] as const;
