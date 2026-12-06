import { shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createTurismoService } from '../services/turismoService';
import type { CiudadIndice } from '../types/turismo';

/** Caracteres mínimos para buscar; coincide con la validación del backend. */
export const MINIMO_BUSQUEDA_DESTINOS = 2;

type Estado = 'idle' | 'pending' | 'success' | 'error';

/** Índice de destinos: las ciudades más conectadas y la búsqueda por ciudad o IATA. */
export function useIndiceDestinos() {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));
  const lecturaBusqueda = useSolicitudVigente();
  const destacados = shallowRef<CiudadIndice[]>([]);
  const estadoDestacados = shallowRef<Estado>('idle');
  const resultados = shallowRef<CiudadIndice[]>([]);
  const estadoBusqueda = shallowRef<Estado>('idle');

  async function cargarDestacados() {
    estadoDestacados.value = 'pending';
    try {
      destacados.value = await servicio.destacados();
      estadoDestacados.value = 'success';
    } catch {
      estadoDestacados.value = 'error';
    }
  }

  /** Con menos de `MINIMO_BUSQUEDA_DESTINOS` caracteres se vuelve al listado de destacados. */
  async function buscar(texto: string) {
    const termino = texto.trim();
    if (termino.length < MINIMO_BUSQUEDA_DESTINOS) {
      lecturaBusqueda.cancelar();
      resultados.value = [];
      estadoBusqueda.value = 'idle';
      return;
    }
    const signal = lecturaBusqueda.iniciar();
    estadoBusqueda.value = 'pending';
    try {
      const encontrados = await servicio.buscar(termino, signal);
      if (signal.aborted) return;
      resultados.value = encontrados;
      estadoBusqueda.value = 'success';
    } catch {
      if (!signal.aborted) estadoBusqueda.value = 'error';
    }
  }

  return { destacados, estadoDestacados, resultados, estadoBusqueda, cargarDestacados, buscar };
}
