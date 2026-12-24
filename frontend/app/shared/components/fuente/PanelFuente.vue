<script setup lang="ts">
import { computed, ref } from "vue";
import ChipsEstadoServicio from "../data/ChipsEstadoServicio.vue";
import type { EstadoFuente } from "../../types/fuente";
import EstadoCarga from "./EstadoCarga.vue";
import { presentarCarga } from "../../utils/presentacionCarga";

/**
 * Estructura común de todas las páginas de proveedor: chips y acciones, última carga y las pestañas
 * Datos, Historial, Pendientes de vincular y Configuración. Cada fuente rellena sus slots.
 */
const props = defineProps<{
  nombre: string;
  estado: EstadoFuente | null;
  error?: string;
  cargando?: boolean;
  guardando?: boolean;
  /** Una carga que salió bien no se anuncia: la pestaña Datos ya la muestra. */
  ocultarExito?: boolean;
}>();
const emit = defineEmits<{ actualizar: []; reintentar: [id: string] }>();
defineSlots<{
  importar?: () => unknown;
  datos?: () => unknown;
  cargas?: () => unknown;
  vinculaciones?: () => unknown;
  configuracion: () => unknown;
}>();

const PESTANAS = [
  { label: "Datos", value: "datos", slot: "datos" as const },
  { label: "Historial", value: "cargas", slot: "cargas" as const },
  { label: "Pendientes de vincular", value: "vinculaciones", slot: "vinculaciones" as const },
  { label: "Configuración", value: "configuracion", slot: "configuracion" as const },
];
const cargaVisible = computed(() => {
  const carga = props.estado?.ultimaCarga;
  return carga && !(props.ocultarExito && presentarCarga(carga).color === "success") ? carga : null;
});
const pestana = ref<string>("datos");
/** Fin de la espera de cuota, si la hay: una carga en curso queda en pausa hasta entonces. */
const reanudaEn = computed(() => {
  const ms = props.estado?.esperaCuotaMs;
  return ms ? new Date(Date.now() + ms).toISOString() : null;
});
const espera = computed(() => {
  const ms = props.estado?.esperaCuotaMs;
  return ms == null ? null : Math.ceil(ms / 1000);
});
/** Explica por qué una carga avanza de a poco sin que falte cuota. */
const ritmo = computed(() => {
  const ms = props.estado?.intervaloLlamadasMs;
  return ms ? `1 llamada cada ${Math.max(1, Math.round(ms / 1000))}\u00a0s` : null;
});
</script>

<template>
  <section class="space-y-4" :aria-label="nombre">
    <div class="flex flex-wrap items-center gap-3">
      <ChipsEstadoServicio
        v-if="estado"
        :etiqueta="`Estado de ${nombre}`"
        :credencial="estado.credencial"
        :pausado="estado.pausado"
        :parcial="estado.parcial"
        :espera-cuota-segundos="espera"
        :ritmo="ritmo" />
      <div class="ms-auto flex flex-wrap gap-2">
        <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="cargando" @click="emit('actualizar')">Actualizar</UButton>
        <slot name="importar" />
      </div>
    </div>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
    <EstadoCarga
      v-if="cargaVisible" :carga="cargaVisible" :guardando="guardando" :ver-historial="pestana !== 'cargas'" :reanuda-en="reanudaEn" :ritmo="ritmo"
      @reintentar="emit('reintentar', $event)" @historial="pestana = 'cargas'" />
    <UTabs v-model="pestana" :items="PESTANAS" variant="link" color="neutral">
      <template #datos><div class="space-y-5 pt-2"><slot name="datos" /></div></template>
      <template #cargas><div class="space-y-5 pt-2"><slot name="cargas" /></div></template>
      <template #vinculaciones><div class="space-y-4 pt-2"><slot name="vinculaciones" /></div></template>
      <!-- Varios productos (EUROCONTROL) se separan con una línea; uno solo no la muestra. -->
      <template #configuracion><div class="divide-y divide-border-subtle pt-2 [&>*]:py-5 [&>*:first-child]:pt-0"><slot name="configuracion" /></div></template>
    </UTabs>
  </section>
</template>
