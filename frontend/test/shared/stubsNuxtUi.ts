import { defineComponent, h } from 'vue';

type Item = Record<string, unknown>;

/** `<select>` real con las opciones de `items`, para poder elegir con `setValue`. */
export const USelect = defineComponent({
  inheritAttrs: false,
  props: { modelValue: [String, Number], items: { type: Array as () => Item[], default: () => [] } },
  emits: ['update:modelValue'],
  setup(props, { attrs, emit }) {
    return () => h('select', {
      id: attrs.id as string,
      value: props.modelValue,
      onChange: (e: Event) => {
        const elegido = props.items.find((i) => String(i.value) === (e.target as HTMLSelectElement).value);
        emit('update:modelValue', elegido?.value);
      },
    }, props.items.map((i) => h('option', { value: i.value as string, selected: i.value === props.modelValue }, String(i.label))));
  },
});

/** Un botón por paso, con «Paso N» y el título, como los muestra el stepper. */
export const UStepper = defineComponent({
  props: { modelValue: [String, Number], items: { type: Array as () => Item[], default: () => [] } },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('div', props.items.map((i) => h('button', { type: 'button', onClick: () => emit('update:modelValue', i.value) }, `${i.description} ${i.title}`)));
  },
});

/** Opciones como botones dentro de un fieldset; respeta `disabled`. */
export const URadioGroup = defineComponent({
  props: { modelValue: [String, Number], items: { type: Array as () => Item[], default: () => [] }, valueKey: String, disabled: Boolean },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () => h('fieldset', props.items.map((i) => h('button', {
      type: 'button', disabled: props.disabled, onClick: () => emit('update:modelValue', i[props.valueKey ?? 'value']),
    }, `${i.label} ${i.description ?? ''}`)));
  },
});
