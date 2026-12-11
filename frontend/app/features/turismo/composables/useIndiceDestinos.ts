import { toValue, type MaybeRefOrGetter } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createTurismoService } from '../services/turismoService';
import type { CiudadIndice } from '../types/turismo';

/** Caracteres mínimos para buscar; coincide con la validación del backend. */
export const MINIMO_BUSQUEDA_DESTINOS = 2;

type Estado = 'idle' | 'pending' | 'success' | 'error';

const estadoDe = (status: string): Estado => (status === 'idle' ? 'pending' : (status as Estado));

/**
 * Índice de destinos: las ciudades más conectadas y la búsqueda por ciudad o IATA, ambas con
 * `useAsyncData`. Los destacados llegan en el HTML del servidor (el mosaico se pinta sin
 * esperar al cliente); la búsqueda usa el término como clave, así que cada término nuevo
 * reemplaza la lectura anterior. `termino` llega ya diferido desde la página.
 */
export function useIndiceDestinos(termino: MaybeRefOrGetter<string>) {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));

  const lecturaDestacados = useAsyncData(
    'destinos:destacados',
    (_nuxtApp, { signal }) => servicio.destacados(signal),
    { lazy: true, default: () => [] as CiudadIndice[] },
  );

  /** El término a buscar, o null si es corto: entonces se vuelve al listado de destacados. */
  const consulta = computed(() => {
    const texto = toValue(termino).trim();
    return texto.length >= MINIMO_BUSQUEDA_DESTINOS ? texto : null;
  });
  const lecturaBusqueda = useAsyncData(
    () => `destinos:buscar:${consulta.value ?? ''}`,
    (_nuxtApp, { signal }) => (consulta.value ? servicio.buscar(consulta.value, signal) : Promise.resolve([])),
    { lazy: true, default: () => [] as CiudadIndice[] },
  );

  const destacados = computed(() => lecturaDestacados.data.value ?? []);
  const estadoDestacados = computed(() => estadoDe(lecturaDestacados.status.value));
  const resultados = computed(() => (consulta.value ? lecturaBusqueda.data.value ?? [] : []));
  const estadoBusqueda = computed<Estado>(() => (consulta.value ? estadoDe(lecturaBusqueda.status.value) : 'idle'));

  return {
    destacados,
    estadoDestacados,
    resultados,
    estadoBusqueda,
    cargarDestacados: () => lecturaDestacados.refresh(),
  };
}
