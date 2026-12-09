<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { formatearCantidad, formatearFechaHora } from "~/shared/utils/formato";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import type { Movimiento, Resultado, Resumen } from "../types/actividad";
import type { Periodo } from "~/shared/types/periodo";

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
const titulo = computed(() => (props.vistaConectividad ? "Conectividad desde despegues" : "Movimientos del mes"));
</script>

<template>
  <div v-if="resultado.cobertura" class="border-y border-border-subtle py-3 text-sm">
    <p>
      Mes publicado · {{ formatearCantidad(resultado.cobertura.filasProcesadas) }} movimientos ·
      Actualización: {{ formatearFechaHora(resultado.cobertura.actualizadoEn) }} ·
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
  <TablaPaginada
    v-if="resultado.cobertura || resultado.datos.length"
    :pagina="pagina"
    :filas="resultado.datos"
    :columnas="columnasMovimientos"
    :total="resultado.total"
    :cargando="cargando"
    unidad="resultados"
    :titulo="titulo"
    :vacio="{ titulo: 'Sin movimientos para estos filtros' }"
    @update:pagina="emit('pagina', $event)"
  >
    <template #encabezado><h3 class="font-semibold">{{ titulo }}</h3></template>
    <template #momento-cell="{ row: { original: fila } }">
      {{ vistaConectividad ? formatearCantidad(fila.movimientosSalida) : `${fila.fechaUtc} · ${fila.movimiento}` }}
    </template>
    <template #ruta-cell="{ row: { original: fila } }">{{ fila.origen }} → {{ fila.destino }}</template>
    <template #operador-cell="{ row: { original: fila } }">
      {{ fila.operador }}<small class="block text-text-muted">{{ fila.clasificacion }}</small>
    </template>
  </TablaPaginada>
</template>
