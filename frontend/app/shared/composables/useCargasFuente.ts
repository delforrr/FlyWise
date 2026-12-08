import { computed, ref, shallowRef } from 'vue';
import type { AdaptadorFuente, CargaFuente, EstadoFuente } from '../types/fuente';
import { mensajeError } from '../utils/errores';
import { cargaEnCurso } from '../utils/presentacionCarga';
import { useSolicitudVigente } from './useSolicitudVigente';
import { useSondeo } from './useSondeo';

const INTERVALO_SONDEO_MS = 3000;
export const ENLACE_MONITOREO = '/admin#actividad-reciente';

/**
 * Estado e historial de cargas de una fuente: pide, reintenta y sigue la carga en curso.
 * `alPublicar` corre cuando termina una carga seguida, para releer los datos.
 */
export function useCargasFuente(adaptador: AdaptadorFuente, nombre: string, alPublicar?: () => unknown) {
  const toast = useToast();
  const estado = shallowRef<EstadoFuente | null>(null);
  const cargas = shallowRef<CargaFuente[]>([]);
  const cargando = ref(false);
  const guardando = ref(false);
  const error = ref('');
  const lectura = useSolicitudVigente();
  const enCurso = computed(() => cargas.value.some(cargaEnCurso));

  async function leer() {
    const signal = lectura.iniciar();
    cargando.value = true;
    try {
      const [nuevoEstado, filas] = await Promise.all([adaptador.estado(signal), adaptador.ejecuciones(signal)]);
      if (signal.aborted) return;
      estado.value = nuevoEstado;
      cargas.value = filas;
      error.value = '';
    } catch (causa) {
      if (!signal.aborted) error.value = mensajeError(causa, `No pudimos consultar ${nombre}`);
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }

  let seguia = false;
  const sondeo = useSondeo(async () => {
    await leer();
    if (enCurso.value) {
      seguia = true;
      return true;
    }
    if (seguia) {
      seguia = false;
      await alPublicar?.();
    }
    return false;
  }, INTERVALO_SONDEO_MS);

  const actualizar = () => sondeo.ejecutar();

  async function pedir(accion: () => Promise<unknown>) {
    guardando.value = true;
    error.value = '';
    try {
      await accion();
      toast.add({
        title: `Carga ${nombre} en cola`,
        description: 'El panel se actualiza solo. El resultado y los descartes se auditan en Monitoreo.',
        color: 'success',
        actions: [{ label: 'Ver en Monitoreo', to: ENLACE_MONITOREO, color: 'neutral', variant: 'outline' }],
      });
      seguia = true;
      await actualizar();
    } catch (causa) {
      error.value = mensajeError(causa, `No se pudo solicitar la carga ${nombre}`);
    } finally {
      guardando.value = false;
    }
  }

  return {
    estado, cargas, cargando, guardando, error, enCurso, actualizar,
    /** Encola una carga propia de la fuente, con el mismo aviso y seguimiento. */
    pedir,
    ejecutar: (opcion?: string) => pedir(() => adaptador.ejecutar(opcion)),
    reintentar: (ejecucionId: string) => pedir(() => adaptador.reintentar(ejecucionId)),
  };
}
