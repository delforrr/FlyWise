import { ref } from 'vue';
import { createCargasVuelosService, type OpcionesCargaVuelos } from '../services/cargasVuelos';
import { useBackendRequest } from './useBackendRequest';
import { useSolicitudVigente } from './useSolicitudVigente';

/** Opciones de la carga manual (último mes cerrado y publicado); se piden al abrir el formulario. */
export function useOpcionesCargaVuelos() {
  const servicio = createCargasVuelosService(useBackendRequest({ notificarError: false }));
  const opciones = ref<OpcionesCargaVuelos>();
  const error = ref('');
  const lectura = useSolicitudVigente();

  async function cargarOpciones() {
    const signal = lectura.iniciar();
    try {
      const leidas = await servicio.opciones(signal);
      if (!signal.aborted) opciones.value = leidas;
    } catch {
      if (!signal.aborted) error.value = 'No pudimos consultar las opciones de carga.';
    }
  }
  return { opciones, error, cargarOpciones };
}
