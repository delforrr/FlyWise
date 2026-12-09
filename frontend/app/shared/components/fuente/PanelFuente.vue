<script setup lang="ts">
import { computed, ref, useSlots } from "vue";
import ChipsEstadoServicio from "../data/ChipsEstadoServicio.vue";
import type { EstadoFuente } from "../../types/fuente";
import EstadoCarga from "./EstadoCarga.vue";
import { presentarCarga } from "../../utils/presentacionCarga";

/**
 * Estructura común de una fuente: chips y acciones, última carga y las pestañas
 * Datos, Historial, Pendientes de vincular y, si la fuente la ofrece, Configuración. Cada fuente rellena sus slots.
 */
const props = defineProps<{
  nombre: string;
  estado: EstadoFuente | null;
  error?: string;
  cargando?: boolean;
  guardando?: boolean;
  pestanaInicial?: "datos" | "cargas" | "vinculaciones" | "configuracion";
  /** Una carga que salió bien no se anuncia: la pestaña Datos ya la muestra. */
  ocultarExito?: boolean;
}>();
const emit = defineEmits<{ actualizar: []; reintentar: [id: string] }>();
defineSlots<{
  configurar?: () => unknown;
  importar?: () => unknown;
  datos?: () => unknown;
  cargas?: () => unknown;
  vinculaciones?: () => unknown;
  configuracion?: () => unknown;
}>();
const slots = useSlots();

const PESTANAS = computed(() => [
  { label: "Datos", value: "datos", slot: "datos" as const },
  { label: "Historial", value: "cargas", slot: "cargas" as const },
  { label: "Pendientes de vincular", value: "vinculaciones", slot: "vinculaciones" as const },
  ...(slots.configuracion ? [{ label: "Configuración", value: "configuracion", slot: "configuracion" as const }] : []),
]);
const cargaVisible = computed(() => {
  const carga = props.estado?.ultimaCarga;
  return carga && !(props.ocultarExito && presentarCarga(carga).color === "success") ? carga : null;
});
const pestana = ref<string>(props.pestanaInicial ?? "datos");
const espera = computed(() => {
  const ms = props.estado?.esperaCuotaMs;
  return ms == null ? null : Math.ceil(ms / 1000);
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
        :espera-cuota-segundos="espera" />
      <div class="ms-auto flex flex-wrap gap-2">
        <slot name="configurar" />
        <UButton color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="cargando" @click="emit('actualizar')">Actualizar</UButton>
        <slot name="importar" />
      </div>
    </div>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert" />
    <EstadoCarga v-if="cargaVisible" :carga="cargaVisible" :guardando="guardando" @reintentar="emit('reintentar', $event)" />
    <UTabs v-model="pestana" :items="PESTANAS" variant="link" color="neutral">
      <template #datos><div class="space-y-5 pt-2"><slot name="datos" /></div></template>
      <template #cargas><div class="space-y-5 pt-2"><slot name="cargas" /></div></template>
      <template #vinculaciones><div class="space-y-4 pt-2"><slot name="vinculaciones" /></div></template>
      <template #configuracion><div class="pt-2"><slot name="configuracion" /></div></template>
    </UTabs>
  </section>
</template>
