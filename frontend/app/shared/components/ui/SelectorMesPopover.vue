<script setup lang="ts">
import CalendarioMeses from "./CalendarioMeses.vue";

/**
 * Calendario de meses en un popover: elegir un mes actualiza el modelo y cierra.
 * El disparador va en el slot por defecto; el slot `pie` recibe `cerrar` para acciones propias.
 */
const props = withDefaults(defineProps<{
  minAnio: number;
  maxAnio: number;
  habilitado: (mes: string) => boolean;
  marcados?: ReadonlySet<string>;
  describir?: (mes: string, disponible: boolean) => string;
  etiqueta: string;
  alinear?: "start" | "end";
  separacion?: number;
}>(), { marcados: undefined, describir: undefined, alinear: "start", separacion: 6 });

const mes = defineModel<string>({ required: true });
const abierto = ref(false);

function cerrar() {
  abierto.value = false;
}

function elegir(valor: string) {
  mes.value = valor;
  cerrar();
}
</script>

<template>
  <UPopover v-model:open="abierto" :content="{ side: 'bottom', align: props.alinear, sideOffset: props.separacion }">
    <slot />
    <template #content>
      <section class="w-72 max-w-[calc(100vw-2rem)] space-y-3 p-3" :aria-label="props.etiqueta">
        <CalendarioMeses
          :model-value="mes"
          :min-anio="props.minAnio"
          :max-anio="props.maxAnio"
          :habilitado="props.habilitado"
          :marcados="props.marcados"
          :describir="props.describir"
          @update:model-value="elegir"
        />
        <slot name="pie" :cerrar="cerrar" />
      </section>
    </template>
  </UPopover>
</template>
