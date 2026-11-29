import { getCurrentScope, onScopeDispose, ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useSolicitudVigente } from './useSolicitudVigente';

/**
 * Consulta periódica: `consultar` corre de a una por vez y, si devuelve `true`, la siguiente
 * se programa al terminar, tras `intervaloMs` (0 o menos no reprograma). Pedir una consulta
 * mientras espera la adelanta. `consultar` maneja sus propios errores: si lanza, el sondeo se
 * detiene. Al cerrar el scope se cancela la consulta en vuelo y no se programan más.
 */
export function useSondeo(consultar: (signal: AbortSignal) => Promise<boolean>, intervaloMs: MaybeRefOrGetter<number>) {
  const consultando = ref(false);
  /** Señal de vida del sondeo: se aborta solo al cerrar el scope. */
  const signal = useSolicitudVigente().iniciar();
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function ejecutar() {
    if (consultando.value || signal.aborted) return;
    clearTimeout(timer);
    consultando.value = true;
    let seguir: boolean;
    try {
      seguir = await consultar(signal);
    } finally {
      consultando.value = false;
    }
    const intervalo = toValue(intervaloMs);
    if (seguir && !signal.aborted && intervalo > 0) timer = setTimeout(ejecutar, intervalo);
  }

  /** Cancela la próxima consulta programada; la que esté en curso termina. */
  const detener = () => clearTimeout(timer);

  if (getCurrentScope()) onScopeDispose(detener);
  return { ejecutar, detener, consultando, signal };
}
