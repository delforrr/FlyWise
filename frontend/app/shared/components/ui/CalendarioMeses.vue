<script setup lang="ts">
import { nombreMes, nombreMesCorto } from "~/shared/utils/mesObservado";

/**
 * Cuadrícula de doce meses con navegación por año. Solo presenta: quien la usa decide qué meses se
 * pueden elegir y cómo se describen. El valor es "AAAA-MM" o vacío.
 */
const props = defineProps<{
  modelValue: string;
  /** Primer y último año navegables. */
  minAnio: number;
  maxAnio: number;
  habilitado: (mes: string) => boolean;
  /** Meses con un punto de referencia (por ejemplo, con datos publicados). */
  marcados?: ReadonlySet<string>;
  /** Texto accesible que sigue al nombre del mes. */
  describir?: (mes: string, habilitado: boolean) => string;
}>();
const emit = defineEmits<{ "update:modelValue": [mes: string] }>();

/** Sin mes elegido se abre en el año en curso, aunque haya años futuros. */
const anioInicial = () => Math.min(props.maxAnio, new Date().getFullYear());
const anioVista = ref(anioInicial());
watch(
  () => props.modelValue,
  (mes) => { anioVista.value = mes ? Number(mes.slice(0, 4)) : anioInicial(); },
  { immediate: true },
);

const meses = computed(() => Array.from({ length: 12 }, (_, indice) => {
  const valor = `${anioVista.value}-${String(indice + 1).padStart(2, "0")}`;
  const disponible = props.habilitado(valor);
  const descripcion = props.describir?.(valor, disponible);
  return {
    valor,
    nombre: nombreMesCorto(valor),
    etiqueta: descripcion ? `${nombreMes(valor)}, ${descripcion}` : nombreMes(valor),
    disponible,
    marcado: props.marcados?.has(valor) ?? false,
    activo: props.modelValue === valor,
  };
}));

function elegir(valor: string) {
  if (props.habilitado(valor)) emit("update:modelValue", valor);
}
</script>

<template>
  <div class="space-y-3">
    <header class="flex items-center justify-between">
      <UButton
        icon="i-lucide-chevron-left" color="neutral" variant="ghost" size="sm" aria-label="Año anterior"
        :disabled="anioVista <= minAnio" @click="anioVista--" />
      <span class="font-semibold tabular-nums" aria-live="polite">{{ anioVista }}</span>
      <UButton
        icon="i-lucide-chevron-right" color="neutral" variant="ghost" size="sm" aria-label="Año siguiente"
        :disabled="anioVista >= maxAnio" @click="anioVista++" />
    </header>
    <div class="grid grid-cols-3 gap-1.5" role="group" aria-label="Meses">
      <UButton
        v-for="mes in meses"
        :key="mes.valor"
        size="md"
        class="relative flex-col justify-center gap-0.5 capitalize"
        :color="mes.activo ? 'primary' : 'neutral'"
        :variant="mes.activo ? 'solid' : 'ghost'"
        :disabled="!mes.disponible"
        :aria-pressed="mes.activo"
        :aria-label="mes.etiqueta"
        @click="elegir(mes.valor)"
      >
        <span>{{ mes.nombre }}</span>
        <span
          v-if="marcados"
          class="size-1.5 rounded-full"
          :class="mes.marcado ? (mes.activo ? 'bg-on-primary' : 'bg-success') : 'bg-transparent'"
          aria-hidden="true"
        />
      </UButton>
    </div>
  </div>
</template>
