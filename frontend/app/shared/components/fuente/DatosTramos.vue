<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { computed } from "vue";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "~/shared/components/pickers/SelectorCatalogo.vue";
import type { FiltrosTramos, TramoFuente } from "~/shared/types/tramos";
import { formatearCantidad } from "~/shared/utils/formato";
import { textoDemora, textoPorcentaje } from "~/shared/utils/metricasTramo";
import { ultimoMesCerrado } from "~/shared/utils/meses";

/** Tramos con sus métricas: lo importante en la tabla y el desglose en un detalle por fila. */
const filtros = defineModel<FiltrosTramos>({ required: true });
defineProps<{ filas: TramoFuente[]; total: number; pagina: number; cargando: boolean; error?: string }>();
const emit = defineEmits<{ consultar: []; pagina: [numero: number]; reintentar: [] }>();

const ANIOS_OFRECIDOS = 6;
const anios = computed(() => {
  const ultimo = Number(ultimoMesCerrado().slice(0, 4));
  return Array.from({ length: ANIOS_OFRECIDOS }, (_, atras) => String(ultimo - atras));
});
const NOMBRES_MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const TODO_EL_ANIO = "todo";
const meses = [
  { value: TODO_EL_ANIO, label: "Todo el año" },
  ...NOMBRES_MES.map((label, i) => ({ value: String(i + 1).padStart(2, "0"), label })),
];
const mes = computed({
  get: () => filtros.value.mes || TODO_EL_ANIO,
  set: (valor: string) => { filtros.value.mes = valor === TODO_EL_ANIO ? "" : valor; },
});

const numerica = { class: { th: "text-right", td: "text-right tabular-nums" } };
const columnas: TableColumn<TramoFuente>[] = [
  { id: "tramo", header: "Tramo", cell: ({ row }) => `${row.original.origen ?? "—"} → ${row.original.destino ?? "—"}` },
  { id: "aerolinea", header: "Aerolínea", cell: ({ row }) => row.original.aerolineaCodigo ?? row.original.aerolinea ?? "—" },
  { id: "vuelos", header: "Vuelos", cell: ({ row }) => formatearCantidad(row.original.vuelosTotales), meta: numerica },
  { id: "otp15", header: "Puntualidad", cell: ({ row }) => textoPorcentaje(row.original.otp15), meta: numerica },
  { id: "cancelacion", header: "Cancelación", cell: ({ row }) => textoPorcentaje(row.original.tasaCancelacion), meta: numerica },
  { id: "demora", header: "Demora", cell: ({ row }) => textoDemora(row.original.demoraPromedioMin), meta: numerica },
  { id: "detalle", header: "", meta: { class: { td: "text-right" } } },
];
const desglose = (tramo: TramoFuente) => [
  ["Aerolínea", tramo.aerolinea ?? "—"],
  ["Puntuales", formatearCantidad(tramo.vuelosPuntuales)],
  ["Cancelados", formatearCantidad(tramo.vuelosCancelados)],
  ["Desviados", formatearCantidad(tramo.vuelosDesviados)],
  ["Sin evidencia", formatearCantidad(tramo.vuelosSinEvidencia)],
  ["Sin estado", formatearCantidad(tramo.vuelosSinEstado)],
  ["Fuentes", tramo.fuentes.join(", ") || "—"],
] as const;
</script>

<template>
  <form class="grid gap-4 rounded-lg bg-surface-card p-4 sm:grid-cols-2 lg:grid-cols-5" aria-label="Consultar tramos" @submit.prevent="emit('consultar')">
    <UFormField label="Año" required>
      <USelect v-model="filtros.anio" :items="anios" aria-label="Año" placeholder="Elegí un año" class="w-full" />
    </UFormField>
    <UFormField label="Mes">
      <USelect v-model="mes" :items="meses" aria-label="Mes" class="w-full" />
    </UFormField>
    <UFormField label="Origen">
      <SelectorAeropuerto v-model="filtros.origenId" label="Origen" />
    </UFormField>
    <UFormField label="Destino">
      <SelectorAeropuerto v-model="filtros.destinoId" label="Destino" />
    </UFormField>
    <UFormField label="Aerolínea">
      <SelectorCatalogo v-model="filtros.aerolineaId" recurso="aerolineas" label="Aerolínea" />
    </UFormField>
    <UButton type="submit" color="neutral" icon="i-lucide-search" class="justify-self-start" :disabled="cargando || !filtros.anio">Consultar</UButton>
  </form>
  <TablaPaginada
    :pagina="pagina"
    :filas="filas"
    :columnas="columnas"
    :total="total"
    :cargando="cargando"
    :error="error"
    unidad="tramos"
    titulo="Puntualidad por tramo"
    :vacio="{ titulo: 'Sin tramos', descripcion: 'No hay métricas para este período y filtros.', icono: 'i-lucide-chart-no-axes-column' }"
    @update:pagina="emit('pagina', $event)"
    @reintentar="emit('reintentar')"
  >
    <template #detalle-cell="{ row }">
      <UPopover>
        <UButton color="neutral" variant="ghost" size="xs" icon="i-lucide-info" :aria-label="`Detalle de ${row.original.origen ?? '—'} a ${row.original.destino ?? '—'}`" />
        <template #content>
          <dl class="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 p-3 text-sm">
            <template v-for="[nombre, valor] in desglose(row.original)" :key="nombre">
              <dt class="text-text-muted">{{ nombre }}</dt>
              <dd class="text-right tabular-nums">{{ valor }}</dd>
            </template>
          </dl>
        </template>
      </UPopover>
    </template>
  </TablaPaginada>
</template>
