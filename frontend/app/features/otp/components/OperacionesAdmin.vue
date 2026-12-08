<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import SelectorAeropuerto from "~/shared/components/pickers/SelectorAeropuerto.vue";
import SelectorCatalogo from "~/shared/components/pickers/SelectorCatalogo.vue";
import { useOperacionesAdmin } from "../composables/useOperacionesAdmin";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import type { EstadoOperacion, Vuelo } from "../types/operaciones";
import { colorDemora, etiquetasEstado, fuentesOperacion } from "../utils/presentacionOperaciones";
import DetalleOperacionModal from "./DetalleOperacionModal.vue";
import SelectorMesOperaciones from "./SelectorMesOperaciones.vue";

const props = defineProps<{ periodoInicial?: string }>();
const {
  registros, total, pagina, filtros, cargando, error, cargar, buscar, irAPagina,
  abierta, detalle, cargandoDetalle, errorDetalle, abrir, cerrar,
} = useOperacionesAdmin(props.periodoInicial);
const resultados = [
  { label: "Todos los resultados", value: "todos" },
  ...(Object.keys(etiquetasEstado) as EstadoOperacion[]).map((value) => ({ label: etiquetasEstado[value], value })),
];
const columnas: TableColumn<Vuelo>[] = [
  { id: "numero", header: "ID", meta: { class: { td: "font-medium" } } },
  { accessorKey: "fechaVuelo", header: "Fecha", meta: { class: { td: "tabular-nums" } } },
  { id: "ruta", header: "Ruta y operador" },
  { id: "resultado", header: "Resultado" },
  { id: "demora", header: "Demora", meta: { class: { th: "text-right", td: "text-right tabular-nums" } } },
  { accessorKey: "fuente", header: "Procedencia" },
  { id: "detalle", header: "Detalle", meta: { class: { th: "text-right", td: "text-right" } } },
];
onMounted(cargar);
</script>

<template>
  <section class="space-y-5" aria-labelledby="operaciones-titulo">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 id="operaciones-titulo" class="text-2xl font-semibold">Vuelos</h1>
        <p class="mt-1 text-sm text-text-muted">
          Operaciones del mes elegido, de la más reciente a la más antigua. El OTP se calcula al publicar; aquí solo se consulta. Las cargas se piden en Indicadores.
        </p>
      </div>
    </header>
    <form aria-label="Filtrar operaciones" class="space-y-4 rounded-lg bg-surface-card p-4 sm:p-5" @submit.prevent="buscar">
      <div class="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <UFormField label="Mes UTC"><SelectorMesOperaciones v-model="filtros.periodo" /></UFormField>
        <UFormField label="Resultado">
          <USelect v-model="filtros.resultado" class="w-full" aria-label="Filtrar resultado" :items="resultados" />
        </UFormField>
        <UButton type="submit" color="neutral" icon="i-lucide-search" :loading="cargando" class="justify-center">Buscar</UButton>
      </div>
      <UCollapsible class="border-t border-border-subtle pt-3">
        <UButton
          type="button"
          color="neutral"
          variant="outline"
          icon="i-lucide-sliders-horizontal"
          trailing-icon="i-lucide-chevron-down"
          class="group"
          :ui="{ trailingIcon: 'group-data-[state=open]:rotate-180' }"
        >
          Más filtros
        </UButton>
        <template #content>
          <div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <UFormField label="Origen"><SelectorAeropuerto v-model="filtros.origenId" label="Filtrar origen" /></UFormField>
            <UFormField label="Destino"><SelectorAeropuerto v-model="filtros.destinoId" label="Filtrar destino" /></UFormField>
            <UFormField label="Aerolínea"><SelectorCatalogo v-model="filtros.aerolineaId" recurso="aerolineas" label="Filtrar aerolínea" /></UFormField>
            <UFormField label="Fuente"><USelect v-model="filtros.fuente" class="w-full" aria-label="Filtrar fuente" :items="[...fuentesOperacion]" /></UFormField>
          </div>
        </template>
      </UCollapsible>
    </form>
    <DetalleOperacionModal
      v-if="abierta"
      :vuelo="abierta"
      :detalle="detalle"
      :cargando="cargandoDetalle"
      :error="errorDetalle"
      @cerrar="cerrar"
      @recargar="abrir(abierta)"
    />
    <TablaPaginada
      :pagina="pagina"
      :filas="registros"
      :columnas="columnas"
      :total="total"
      :cargando="cargando"
      :error="error"
      unidad="operaciones"
      titulo="Operaciones registradas"
      :vacio="{
        titulo: 'Sin operaciones',
        descripcion: 'No hay operaciones para estos filtros. Probá con otro mes o resultado.',
        icono: 'i-lucide-plane',
      }"
      @update:pagina="irAPagina"
      @reintentar="cargar"
    >
      <template #numero-cell="{ row: { original: vuelo } }">{{ vuelo.numeroVuelo }}</template>
      <template #ruta-cell="{ row: { original: vuelo } }">
        {{ vuelo.origen.iata ?? vuelo.origen.nombre }} → {{ vuelo.destino.iata ?? vuelo.destino.nombre }}
        <p class="text-text-muted">{{ vuelo.aerolinea.nombre }}</p>
      </template>
      <template #resultado-cell="{ row: { original: vuelo } }">{{ etiquetasEstado[vuelo.estado] }}</template>
      <template #demora-cell="{ row: { original: vuelo } }">
        <UBadge
          v-if="vuelo.demoraLlegadaMinutos !== null"
          :color="colorDemora(vuelo.demoraLlegadaMinutos)"
          variant="subtle"
          size="sm"
          class="rounded-full font-mono tabular-nums"
        >
          {{ vuelo.demoraLlegadaMinutos }} min
        </UBadge>
        <span v-else>—</span>
      </template>
      <template #detalle-cell="{ row: { original: vuelo } }">
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-eye"
          :aria-label="`Ver operación ${vuelo.numeroVuelo}`"
          @click="abrir(vuelo)"
        >
          Ver detalle
        </UButton>
      </template>
    </TablaPaginada>
  </section>
</template>
