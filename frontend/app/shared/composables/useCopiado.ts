import { getCurrentScope, onScopeDispose, ref } from 'vue';

/** Tiempo que un botón muestra "Copiado" después de copiar. */
const AVISO_COPIADO_MS = 1800;

/**
 * Copia texto al portapapeles y recuerda qué elemento se copió (`copiado`) mientras dura el
 * aviso. Sin API de portapapeles (contexto no seguro) no hace nada.
 *
 * Se mantiene sobre `writeText` en lugar de `useClipboard`: aquel escribe un `ClipboardItem`
 * y solo expone un booleano `copied`, mientras que la UI necesita saber qué fila se copió.
 */
export function useCopiado() {
  const copiado = ref<string | null>(null);
  let aviso: ReturnType<typeof setTimeout> | undefined;

  async function copiar(texto: string, id = 'copiado') {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(texto);
    copiado.value = id;
    clearTimeout(aviso);
    aviso = setTimeout(() => { copiado.value = null; }, AVISO_COPIADO_MS);
  }

  if (getCurrentScope()) onScopeDispose(() => clearTimeout(aviso));
  return { copiado, copiar };
}
