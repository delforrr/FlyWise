import type { FormError } from '@nuxt/ui';
import { useTemplateRef, watch } from 'vue';

/**
 * Muestra junto a cada campo de un UForm los errores de validación que devolvió el backend.
 * El UForm del componente debe declarar `ref="<clave>"`.
 */
export function useServerFormErrors(errores: () => FormError[] | undefined, clave = 'formulario') {
  const formulario = useTemplateRef<{ setErrors: (errores: FormError[]) => void }>(clave);
  watch(errores, actuales => formulario.value?.setErrors(actuales ?? []));
}
