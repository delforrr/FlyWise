<script setup lang="ts" generic="T extends TableData">
import type { TableColumn, TableData, TableRow } from "@nuxt/ui";
import { computed } from "vue";
import { LIMITE_PAGINA } from "../../services/http";
import type { EstadoVacio } from "../../types/listado";

/**
 * Listado administrativo paginado: tarjeta con encabezado (filtros), error con reintento,
 * estado vacío, tabla y pie con el rango visible y la paginación. Las celdas propias se
 * pasan como en UTable (`<columna>-cell`).
 */
const pagina = defineModel<number>("pagina", { required: true });
const props = withDefaults(
  defineProps<{
    filas: T[];
    columnas: TableColumn<T>[];
    total: number;
    cargando: boolean;
    /** Sustantivo plural del pie: "12 países", "1–20 de 45 registros". */
    unidad: string;
    vacio: EstadoVacio;
    error?: string;
    porPagina?: number;
    /** Título accesible de la tabla. */
    titulo?: string;
  }>(),
  { error: "", porPagina: LIMITE_PAGINA, titulo: undefined },
);
const emit = defineEmits<{ reintentar: [] }>();
const slots = defineSlots<
  { encabezado?: () => unknown } & { [celda: `${string}-cell`]: (contexto: { row: TableRow<T> }) => unknown }
>();
const celdas = computed(() => Object.keys(slots).filter((nombre): nombre is `${string}-cell` => nombre.endsWith("-cell")));

const rango = computed(() => {
  if (props.total <= props.porPagina) return `${props.total} ${props.unidad}`;
  const desde = (pagina.value - 1) * props.porPagina + 1;
  return `${desde}–${Math.min(pagina.value * props.porPagina, props.total)} de ${props.total} ${props.unidad}`;
});
</script>

<template>
  <UCard>
    <template v-if="$slots.encabezado" #header><slot name="encabezado" /></template>
    <UAlert v-if="error" color="error" variant="subtle" :description="error" role="alert">
      <template #actions><UButton variant="outline" color="neutral" @click="emit('reintentar')">Reintentar</UButton></template>
    </UAlert>
    <UEmpty
      v-else-if="!cargando && !filas.length"
      variant="naked"
      :icon="vacio.icono ?? 'i-lucide-search-x'"
      :title="vacio.titulo"
      :description="vacio.descripcion"
      :actions="vacio.acciones"
    />
    <UTable
      v-else
      :data="filas"
      :columns="columnas"
      :loading="cargando"
      :aria-busy="cargando"
      :empty="cargando ? 'Cargando…' : vacio.titulo"
      :caption="titulo"
      :ui="{ caption: 'sr-only' }"
    >
      <template v-for="nombre in celdas" :key="nombre" #[nombre]="contexto">
        <slot :name="nombre" v-bind="contexto" />
      </template>
    </UTable>
    <template v-if="total && !error" #footer>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span class="text-sm text-text-muted tabular-nums">{{ rango }}</span>
        <UPagination v-if="total > porPagina" v-model:page="pagina" :total="total" :items-per-page="porPagina" :disabled="cargando" />
      </div>
    </template>
  </UCard>
</template>
