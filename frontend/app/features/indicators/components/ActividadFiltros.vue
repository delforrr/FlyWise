<script setup lang="ts">
import { computed } from "vue";
import type { FiltrosActividad } from "../services/actividadService";
import type { Opciones } from "../types/actividad";

const filtros = defineModel<FiltrosActividad>({ required: true });
const conectividad = defineModel<boolean>("conectividad", { required: true });
const props = defineProps<{ opciones: Opciones; cargando: boolean }>();
const emit = defineEmits<{ consultar: [] }>();

const MOVIMIENTOS = [
  { label: "Todos", value: "todos" },
  { label: "Despegue", value: "DESPEGUE" },
  { label: "Aterrizaje", value: "ATERRIZAJE" },
];
const TODAS = "todas";
const conTodas = (valores: string[]) => [{ label: "Todas", value: TODAS }, ...valores.map((value) => ({ label: value, value }))];
/** El selector no admite el valor vacío: "todas" lo representa. */
const filtro = (clave: "clasificacion" | "calidad") => computed({
  get: () => filtros.value[clave] || TODAS,
  set: (valor: string) => { filtros.value[clave] = valor === TODAS ? "" : valor; },
});
const clasificacion = filtro("clasificacion");
const calidad = filtro("calidad");
const meses = computed(() => props.opciones.meses.map((value) => ({ label: value, value })));
</script>

<template>
  <form aria-label="Consultar actividad" class="space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" @submit.prevent="emit('consultar')">
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <UFormField label="Mes publicado (UTC)">
        <USelect v-model="filtros.periodo" aria-label="Mes publicado" class="w-full" :items="meses" :disabled="!meses.length" />
      </UFormField>
      <UFormField label="Aeropuerto ANAC"><UInput v-model="filtros.aeropuerto" class="w-full" placeholder="Código, p. ej. AER" /></UFormField>
      <UFormField label="Movimiento"><USelect v-model="filtros.movimiento" class="w-full" :items="MOVIMIENTOS" /></UFormField>
      <UFormField label="Clasificación"><USelect v-model="clasificacion" class="w-full" :items="conTodas(opciones.clasificaciones)" /></UFormField>
    </div>
    <UCollapsible>
      <UButton icon="i-lucide-sliders-horizontal" type="button" variant="outline" color="neutral" trailing-icon="i-lucide-chevron-down">Más filtros</UButton>
      <template #content>
        <div class="grid gap-4 pt-3 sm:grid-cols-3">
          <UFormField label="Operador"><UInput v-model="filtros.operador" class="w-full" placeholder="Nombre en la fuente" /></UFormField>
          <UFormField label="Calidad"><USelect v-model="calidad" class="w-full" :items="conTodas(opciones.calidades)" /></UFormField>
          <UCheckbox v-model="conectividad" label="Conectividad · solo despegues" class="self-end pb-2" />
        </div>
      </template>
    </UCollapsible>
    <UButton type="submit" icon="i-lucide-search" color="neutral" :loading="cargando">Consultar</UButton>
  </form>
</template>
