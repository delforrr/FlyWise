import type { DatosServicioOperaciones } from '../services/etlService';
import { useEtlData } from './useEtlData';

/** Alta y edición de un servicio de operaciones (OAG o BTS). */
export function useServicioOperaciones() {
  const { servicio, refresh } = useEtlData();
  return {
    guardar: (datos: DatosServicioOperaciones, id?: string) => servicio.guardarServicioOperaciones(datos, id),
    refresh,
  };
}
