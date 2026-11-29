<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { formatearCantidad } from "~/shared/utils/formato";
import { LIMITE_ACTIVIDAD } from "../services/actividadService";
import type { Movimiento, Resultado, Resumen } from "../types/actividad";
import type { Periodo } from "~/types/periodo";

const props = defineProps<{
  resultado: Resultado;
  vistaConectividad: boolean;
  periodoConsultado: Periodo;
  pagina: number;
  cargando: boolean;
}>();
const emit = defineEmits<{ pagina: [numero: number] }>();

const columnasResumen: TableColumn<Resumen>[] = [
  { accessorKey: "clasificacion", header: "Clasificación" },
  ...(["movimientos", "despegues", "aterrizajes"] as const).map((clave) => ({
    id: clave,
    header: clave[0]!.toUpperCase() + clave.slice(1),
    cell: ({ row }: { row: { original: Resumen } }) => formatearCantidad(row.original[clave]),
    meta: { class: { th: "text-right", td: "text-right tabular-nums" } },
  })),
];
const columnasMovimientos = computed<TableColumn<Movimiento>[]>(() => [
  { id: "momento", header: props.vistaConectividad ? "Salidas" : "Fecha UTC / movimiento" },
  { id: "ruta", header: "Origen → destino (ANAC)", meta: { class: { td: "whitespace-nowrap" } } },
  { id: "operador", header: "Operador / clasificación" },
  ...(props.vistaConectividad ? [] : [{ accessorKey: "calidad", header: "Calidad" }]),
]);
</script>

<template>
  <div v-if="resultado.cobertura" class="border-y border-border-subtle py-3 text-sm">
    <p>
      Mes publicado · {{ formatearCantidad(resultado.cobertura.filasProcesadas) }} movimientos ·
      Actualización: {{ resultado.cobertura.actualizadoEn }} ·
      <a :href="resultado.cobertura.uri" class="underline" target="_blank" rel="noopener noreferrer">CSV de origen</a>
    </p>
  </div>
  <UEmpty
    v-else
    variant="subtle"
    icon="i-lucide-calendar"
    :title="`Sin publicación para ${periodoConsultado}`"
    description="Importá el mes para consultar sus movimientos."
  />
  <UTable
    v-if="resultado.resumen.length"
    :data="resultado.resumen"
    :columns="columnasResumen"
    caption="Resumen por clasificación"
    :ui="{ caption: 'mb-3 text-left font-semibold' }"
  />
  <UTable
    v-if="resultado.datos.length"
    :data="resultado.datos"
    :columns="columnasMovimientos"
    :caption="`${vistaConectividad ? 'Conectividad desde despegues' : 'Movimientos del mes'} · ${formatearCantidad(resultado.total)} resultados`"
    :ui="{ caption: 'mb-3 text-left font-semibold' }"
  >
    <template #momento-cell="{ row: { original: fila } }">
      {{ vistaConectividad ? formatearCantidad(fila.movimientosSalida) : `${fila.fechaUtc} · ${fila.movimiento}` }}
    </template>
    <template #ruta-cell="{ row: { original: fila } }">{{ fila.origen }} → {{ fila.destino }}</template>
    <template #operador-cell="{ row: { original: fila } }">
      {{ fila.operador }}<small class="block text-text-muted">{{ fila.clasificacion }}</small>
    </template>
  </UTable>
  <UEmpty v-else-if="resultado.cobertura" variant="subtle" title="Sin movimientos para estos filtros" />
  <div v-if="resultado.total > LIMITE_ACTIVIDAD" class="flex justify-end">
    <UPagination
      :page="pagina"
      :total="resultado.total"
      :items-per-page="LIMITE_ACTIVIDAD"
      :disabled="cargando"
      @update:page="emit('pagina', $event)"
    />
  </div>
</template>
