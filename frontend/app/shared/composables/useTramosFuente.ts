import { reactive } from 'vue';
import { createTramosService, periodoDeFiltros } from '../services/tramosFuente';
import type { FiltrosTramos, TramoFuente } from '../types/tramos';
import { mensajeError } from '../utils/errores';
import { useBackendRequest } from './useBackendRequest';
import { useListadoPaginado } from './useListadoPaginado';

/** Tramos de una fuente con su filtro de año y mes; releen solo con `reiniciar` o `cargar`. */
export function useTramosFuente(base: string) {
  const servicio = createTramosService(useBackendRequest({ notificarError: false }), base);
  const filtros = reactive<FiltrosTramos>({ anio: '', mes: '', origenId: null, destinoId: null, aerolineaId: null });
  const listado = useListadoPaginado<TramoFuente>({
    automatico: false,
    leer: ({ pagina, signal }) => (periodoDeFiltros(filtros)
      ? servicio.listar(filtros, pagina, signal)
      : Promise.resolve({ datos: [], total: 0, pagina: 1, limite: 20 })),
    mensajeError: causa => mensajeError(causa, 'No se pudieron consultar los tramos'),
  });

  /** Abre los datos en el último período publicado (`AAAA-MM`); no pisa si no hay ninguno. */
  function abrirEn(periodo: string | null | undefined) {
    if (!periodo) return;
    [filtros.anio = '', filtros.mes = ''] = periodo.split('-');
  }

  return { filtros, listado, abrirEn };
}
