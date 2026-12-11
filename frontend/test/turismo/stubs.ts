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
          'aria-expanded': attrs['aria-expanded'], 'aria-controls': attrs['aria-controls'], 'aria-pressed': attrs['aria-pressed'], onClick: () => emit('click'),
        }, props.label ?? slots.default?.());
  },
});

export const stubsUi = {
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
