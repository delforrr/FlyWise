import { useBackendRequest } from "~/shared/composables/useBackendRequest";

export type TipoCorrespondenciaBts = "aeropuertos" | "operadores";
export interface CorrespondenciaBts { identificador: string; codigo: string }

const API = "/administracion/bts/correspondencias";
export const LIMITE_CORRESPONDENCIAS_BTS = 20;

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function useCorrespondenciasBts() {
  const request = useBackendRequest({ notificarError: false });
  const tipo = ref<TipoCorrespondenciaBts>("aeropuertos");
  const pendientes = ref<CorrespondenciaBts[]>([]);
  const total = ref(0);
  const pagina = ref(1);
  const cargando = ref(false);
  const error = ref("");

  async function cargar() {
    cargando.value = true;
    error.value = "";
    try {
      const respuesta = await request<{ datos: CorrespondenciaBts[]; total: number }>(API, {
        query: { tipo: tipo.value, pagina: pagina.value },
      });
      pendientes.value = respuesta.datos;
      total.value = respuesta.total;
    } catch {
      error.value = "No se pudieron cargar las correspondencias de BTS.";
    } finally {
      cargando.value = false;
    }
  }

  /** Vincula el código con una entidad del catálogo y vuelve a la primera página de pendientes. */
  async function vincular(identificador: string, entidadId: string) {
    await request(API, { method: "PATCH", body: { tipo: tipo.value, identificador, entidadId } });
    pagina.value = 1;
    await cargar();
  }

  watch(tipo, () => {
    pagina.value = 1;
    void cargar();
  });
  watch(pagina, () => void cargar());

  return { tipo, pendientes, total, pagina, cargando, error, cargar, vincular };
}
