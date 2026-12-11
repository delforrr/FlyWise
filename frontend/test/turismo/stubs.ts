import { defineComponent, h } from 'vue';

/** Stubs de Nuxt UI suficientes para leer texto, enlaces y estados accesibles. */
export const UButton = defineComponent({
  inheritAttrs: false,
  props: { to: [String, Object], label: String },
  emits: ['click'],
  setup(props, { attrs, emit, slots }) {
    return () => props.to
      ? h('a', { href: typeof props.to === 'string' ? props.to : JSON.stringify(props.to), 'aria-label': attrs['aria-label'] }, props.label ?? slots.default?.())
      : h('button', {
          'aria-label': attrs['aria-label'], 'aria-expanded': attrs['aria-expanded'], 'aria-controls': attrs['aria-controls'], 'aria-pressed': attrs['aria-pressed'], onClick: () => emit('click'),
        }, props.label ?? slots.default?.());
  },
});

/** Tabla real mínima: caption, encabezados y una fila por elemento de `data`. */
export const UTable = defineComponent({
  props: { data: { type: Array as () => Record<string, unknown>[], default: () => [] }, columns: { type: Array as () => { accessorKey: string; header: string }[], default: () => [] }, caption: String },
  setup(props, { slots }) {
    return () => h('table', [
      h('caption', props.caption ?? slots.caption?.()),
      h('thead', h('tr', props.columns.map((c) => h('th', c.header)))),
      h('tbody', props.data.map((fila) => h('tr', props.columns.map((c) => h('td', String(fila[c.accessorKey] ?? '')))))),
    ]);
  },
});

export const stubsUi = {
  UTable,
  UButton,
  UBadge: { template: '<span><slot /></span>' },
  UIcon: true,
  USkeleton: true,
  UCollapsible: { template: '<div><slot /><slot name="content" /></div>' },
  UEmpty: { props: ['title', 'description'], template: '<div><h2>{{ title }}</h2><p>{{ description }}</p><slot name="actions" /></div>' },
  UInput: { props: ['modelValue'], emits: ['update:modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">' },
  NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
  OtpBadge: { props: ['nivel', 'otp15'], template: '<span>{{ nivel }}</span>' },
  ClientOnly: { template: '<div />' },
};
