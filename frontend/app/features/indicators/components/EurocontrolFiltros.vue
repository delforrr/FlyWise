<script setup lang="ts">
import { computed } from "vue";
import { LIMITE_PAGINA } from "~/shared/services/http";
import type { FiltrosEurocontrol } from "../types/eurocontrol";
import { OPCIONES_PRODUCTO, TODOS, opcionesAmbito, opcionesGranularidad } from "../utils/presentacionEurocontrol";

const filtros = defineModel<FiltrosEurocontrol>({ required: true });
defineProps<{
  instantaneas: { label: string; value: string }[];
  pagina: number;
  total: number;
  cargandoInstantaneas: boolean;
  cargando: boolean;
}>();
const emit = defineEmits<{ consultar: []; producto: []; instantaneas: [pagina: number] }>();

// Los selectores no admiten el valor vacío: "todos"/"ultima" lo representan.
const conTodos = (clave: "ambito" | "granularidad") => computed({
  get: () => filtros.value[clave] || TODOS,
  set: (valor: string) => { filtros.value[clave] = valor === TODOS ? "" : valor; },
});
const ambito = conTodos("ambito");
const granularidad = conTodos("granularidad");
const instantanea = computed({
  get: () => filtros.value.instantaneaId || "ultima",
  set: (valor: string) => { filtros.value.instantaneaId = valor === "ultima" ? "" : valor; },
});
</script>

<template>
  <form class="space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" aria-label="Consultar indicadores" @submit.prevent="emit('consultar')">
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <UFormField label="Producto">
        <USelect v-model="filtros.producto" aria-label="Producto" class="w-full" :items="OPCIONES_PRODUCTO" @update:model-value="emit('producto')" />
      </UFormField>
      <UFormField label="Ámbito">
        <USelect v-model="ambito" :items="opcionesAmbito(filtros.producto)" class="w-full" />
      </UFormField>
      <UFormField label="Granularidad">
        <USelect v-model="granularidad" :items="opcionesGranularidad(filtros.producto)" aria-label="Granularidad" class="w-full" />
      </UFormField>
      <UFormField label="Entidad">
        <UInput v-model="filtros.entidad" placeholder="Código ICAO o país exacto" class="w-full" />
      </UFormField>
      <UFormField label="Instantánea">
        <USelect v-model="instantanea" :items="instantaneas" aria-label="Instantánea" class="w-full" />
      </UFormField>
    </div>
    <!-- Las instantáneas llegan de a veinte, de la más reciente a la más antigua. -->
    <div v-if="total > LIMITE_PAGINA" class="flex items-center gap-2 text-xs">
      <UButton icon="i-lucide-chevron-left" color="neutral" variant="outline" :disabled="cargandoInstantaneas || pagina <= 1" @click="emit('instantaneas', pagina - 1)">
        Más recientes
      </UButton>
      <UButton trailing-icon="i-lucide-chevron-right" color="neutral" variant="outline" :disabled="cargandoInstantaneas || pagina * LIMITE_PAGINA >= total" @click="emit('instantaneas', pagina + 1)">
        Más antiguas
      </UButton>
    </div>
    <UButton color="neutral" icon="i-lucide-search" type="submit" :disabled="cargando">Consultar</UButton>
  </form>
</template>
