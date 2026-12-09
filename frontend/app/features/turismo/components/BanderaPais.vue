<script setup lang="ts">
import { iconoBandera, nombrePais } from "../utils/paises";

/**
 * Bandera rectangular del país. Decorativa por defecto (el nombre suele estar al lado);
 * con `etiquetada` se anuncia con el nombre del país.
 */
const props = defineProps<{ codigo: string | null; etiquetada?: boolean }>();
const icono = computed(() => iconoBandera(props.codigo));
const nombre = computed(() => nombrePais(props.codigo, ""));
</script>

<template>
  <UIcon
    v-if="icono"
    :name="icono"
    class="h-[0.75em] w-[1em] shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgb(0_0_0/0.12)]"
    :role="etiquetada && nombre ? 'img' : undefined"
    :aria-label="etiquetada && nombre ? `Bandera de ${nombre}` : undefined"
    :aria-hidden="etiquetada && nombre ? undefined : 'true'"
  />
</template>
