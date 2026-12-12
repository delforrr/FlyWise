import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import type { CambioFuente } from '../services/etlService';
import { useEtlData } from './useEtlData';

const LIMITE_CAMBIOS = 10;

/** Poblaciones publicadas por otra fuente que cambiarían al ejecutar el servicio; se piden a demanda. */
export function useCambiosFuente(procesoId: () => string, periodo: () => string) {
  const { servicio } = useEtlData();
  const { registros: cambios, total, cargando, error, pagina, irAPagina } = useListadoPaginado<CambioFuente>({
    automatico: false,
    leer: ({ pagina, signal }) => servicio.cambiosDeFuente(procesoId(), { periodo: periodo(), pagina, limite: LIMITE_CAMBIOS }, signal),
    mensajeError: () => 'No se pudieron consultar las publicaciones vigentes.',
  });
  return { cambios, total, cargando, error, pagina, limite: LIMITE_CAMBIOS, cargar: irAPagina };
}
