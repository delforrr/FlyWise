import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useListadoPaginado } from '~/shared/composables/useListadoPaginado';
import { createIdentidadesService } from '../services/identidadesService';
import type { PendingIdentity } from '../types/identidades';

/** Identidades de OurAirports/OpenFlights sin aeropuerto: el componente presenta sus propios errores. */
export function useSourceIdentities() {
  const servicio = createIdentidadesService(useBackendRequest({ notificarError: false }));
  const verRechazadas = ref(false);
  const { registros: identities, total, pagina, cargando: loading, error, cargar: load, irAPagina } = useListadoPaginado<PendingIdentity>({
    automatico: false,
    leer: ({ pagina, signal }) => servicio.pendientes(pagina, verRechazadas.value, signal),
    mensajeError: () => 'No se pudieron consultar las correspondencias pendientes.',
  });

  async function resolve(identity: PendingIdentity, aeropuertoId: string) {
    await servicio.vincular(identity, aeropuertoId);
    await load();
  }

  async function reject(identity: PendingIdentity, rechazado = true) {
    await servicio.marcarRechazo(identity, rechazado);
    await load();
  }

  async function rejectAll() {
    const resultado = await servicio.rechazarTodas();
    pagina.value = 1;
    await load();
    return resultado;
  }

  return { identities, total, loading, error, pagina, verRechazadas, irAPagina, load, resolve, reject, rejectAll };
}
