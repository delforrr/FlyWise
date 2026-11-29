import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import type { FormError } from '@nuxt/ui';
import { useServerFormErrors } from '../../app/shared/composables/useServerFormErrors';

describe('useServerFormErrors', () => {
  it('pasa al UForm los errores que llegan del backend y los limpia al vaciarse', async () => {
    const setErrors = vi.fn();
    const errores = ref<FormError[] | undefined>();
    const Formulario = defineComponent({ setup: (_, { expose }) => { expose({ setErrors }); return () => h('form'); } });
    mount(defineComponent({
      setup() {
        useServerFormErrors(() => errores.value);
        return () => h(Formulario, { ref: 'formulario' });
      },
    }));
    errores.value = [{ name: 'correo', message: 'Ese correo ya existe.' }];
    await nextTick();
    expect(setErrors).toHaveBeenLastCalledWith([{ name: 'correo', message: 'Ese correo ya existe.' }]);
    errores.value = undefined;
    await nextTick();
    expect(setErrors).toHaveBeenLastCalledWith([]);
  });
});
