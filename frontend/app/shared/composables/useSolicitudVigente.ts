import { getCurrentScope, onScopeDispose } from 'vue';

/**
 * Lecturas donde solo importa la última: iniciar una nueva cancela la anterior, y el
 * consumidor descarta la respuesta cuando su `signal` ya fue abortado. Se cancela sola
 * al desmontar el componente o cerrar el scope que la creó.
 */
export function useSolicitudVigente() {
  let actual: AbortController | undefined;

  function iniciar(): AbortSignal {
    actual?.abort();
    actual = new AbortController();
    return actual.signal;
  }

  function cancelar() {
    actual?.abort();
    actual = undefined;
  }

  if (getCurrentScope()) onScopeDispose(cancelar);
  return { iniciar, cancelar };
}
