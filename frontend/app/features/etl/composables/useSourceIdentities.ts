import { ref } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useBuscadorAeropuertos } from '~/shared/composables/useBuscadorAeropuertos';

export interface PendingIdentity {
  fuente: string;
  identificador: string;
  observacion: { nombre?: string; iata?: string; icao?: string };
  rechazadoEn?: string | null;
}

export function useSourceIdentities() {
  const request = useBackendRequest();
  const identities = ref<PendingIdentity[]>([]);
  const loading = ref(false), error = ref('');
  const { termino: searchTerm, opciones: options, buscando: searching } = useBuscadorAeropuertos(request, mensaje => { error.value = mensaje; });
  const pagina = ref(1);
  const verRechazadas = ref(false);

  async function load() {
    loading.value = true;
    error.value = '';
    try {
      identities.value = await request<PendingIdentity[]>('/administracion/fuentes/identidades', {
        query: { pagina: pagina.value, limite: 20, rechazadas: verRechazadas.value },
      });
    } catch { error.value = 'No se pudieron consultar las correspondencias pendientes.'; }
    finally { loading.value = false; }
  }

  async function changePage(delta: number) {
    pagina.value = Math.max(1, pagina.value + delta);
    await load();
  }

  async function resolve(identity: PendingIdentity, aeropuertoId: string) {
    await request(`/administracion/fuentes/identidades/${encodeURIComponent(identity.fuente)}/${encodeURIComponent(identity.identificador)}`, { method: 'PATCH', body: { aeropuertoId } });
    await load();
  }

  async function reject(identity: PendingIdentity, rechazado = true) {
    await request(`/administracion/fuentes/identidades/${encodeURIComponent(identity.fuente)}/${encodeURIComponent(identity.identificador)}/rechazo`, {
      method: 'PATCH',
      body: { rechazado },
    });
    await load();
  }

  // Afecta a TODAS las pendientes de OurAirports/OpenFlights, no a la página visible.
  async function rejectAll() {
    const resultado = await request<{ rechazadas: number }>('/administracion/fuentes/identidades/rechazar-todo', {
      method: 'PATCH',
    });
    await load();
    return resultado;
  }

  return {
    identities,
    options,
    loading, searching, searchTerm, error, pagina, verRechazadas,
    changePage, load, resolve, reject, rejectAll,
  };
}
