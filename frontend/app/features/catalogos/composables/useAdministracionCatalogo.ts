import { refDebounced } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import { usePaginaPorFiltro } from "~/shared/composables/usePaginaPorFiltro";
import { useSolicitudVigente } from "~/shared/composables/useSolicitudVigente";
import { mensajeBackend } from "~/shared/services/http";
import { ErrorSolicitud, erroresDeCampo } from "~/shared/utils/erroresCampo";
import type { DatosCatalogo, DatosOferta, RecursoCatalogo, RegistroCatalogo } from "../schemas/catalogos";
import { createCatalogosService } from "../services/catalogosService";

// El formulario presenta `activa` como el selector `actividad`.
const ALIAS_CAMPOS = { activa: "actividad" };
const ESPERA_BUSQUEDA_MS = 250;

function mensaje(causa: unknown) {
  return mensajeBackend(causa) ?? "No pudimos completar la solicitud. Intentá nuevamente.";
}

/** Traduce el error de una mutación conservando los errores por campo para el formulario. */
function fallo(causa: unknown) {
  return new ErrorSolicitud(mensaje(causa), erroresDeCampo(causa, ALIAS_CAMPOS));
}

export function useAdministracionCatalogo(recurso: RecursoCatalogo) {
  const servicio = createCatalogosService(useBackendRequest());
  const toast = useToast();
  const registros = ref<RegistroCatalogo[]>([]);
  const total = ref(0);
  const limite = 20;
  const busqueda = ref("");
  const busquedaAplicada = refDebounced(computed(() => busqueda.value.trim()), ESPERA_BUSQUEDA_MS);
  const estado = ref("vigentes");
  /** Solo rutas: "con" o "sin" ofertas; "todas" no filtra. */
  const filtroOfertas = ref<"todas" | "con" | "sin">("todas");
  // Un filtro nuevo vuelve a la primera página.
  const pagina = usePaginaPorFiltro(() => [busquedaAplicada.value, estado.value, filtroOfertas.value]);
  const cargando = ref(false);
  const guardando = ref(false);
  const error = ref("");
  const lectura = useSolicitudVigente();

  async function cargar() {
    const signal = lectura.iniciar();
    cargando.value = true;
    error.value = "";
    try {
      const resultado = await servicio.listar(recurso, {
        busqueda: busquedaAplicada.value,
        estado: estado.value,
        ofertas: recurso === "rutas" && filtroOfertas.value !== "todas" ? filtroOfertas.value : undefined,
        pagina: pagina.value,
        limite,
      }, signal);
      if (signal.aborted) return;
      registros.value = resultado.datos;
      total.value = resultado.total;
    } catch (causa: unknown) {
      if (!signal.aborted) error.value = mensaje(causa);
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }
  watch([busquedaAplicada, estado, filtroOfertas, pagina], () => void cargar());

  /** Ejecuta una mutación de a una por vez, avisa el resultado y traduce el error para el formulario. */
  async function mutar(accion: () => Promise<unknown>, aviso: { title: string; description?: string }, despues = cargar) {
    if (guardando.value) return false;
    guardando.value = true;
    try {
      await accion();
      toast.add({ ...aviso, color: "success" });
      await despues();
      return true;
    } catch (causa: unknown) {
      throw fallo(causa);
    } finally {
      guardando.value = false;
    }
  }

  async function detalle(id: string, signal?: AbortSignal) {
    try {
      return await servicio.detalle(recurso, id, signal);
    } catch (causa: unknown) {
      throw fallo(causa);
    }
  }

  const guardar = (datos: DatosCatalogo | { protegidoManualmente: false }, id?: string) =>
    mutar(() => servicio.guardar(recurso, datos, id), { title: id ? "Cambios guardados" : "Registro creado" });

  // Archivar el último registro de una página vuelve a la anterior; ese cambio de página relee.
  const archivar = (id: string) =>
    mutar(
      () => servicio.archivar(recurso, id),
      { title: "Registro archivado", description: "Se conservan sus relaciones y datos históricos." },
      async () => {
        if (registros.value.length === 1 && pagina.value > 1) pagina.value--;
        else await cargar();
      },
    );

  const guardarOferta = (rutaId: string, datos: DatosOferta, ofertaId?: string) =>
    mutar(() => servicio.guardarOferta(rutaId, datos, ofertaId), { title: "Oferta guardada" });

  const archivarOferta = (rutaId: string, ofertaId: string) =>
    mutar(() => servicio.archivarOferta(rutaId, ofertaId), { title: "Oferta archivada" });

  return {
    registros, total, pagina, limite, busqueda, estado, filtroOfertas, cargando, guardando, error,
    cargar, detalle, guardar, archivar, guardarOferta, archivarOferta,
  };
}
