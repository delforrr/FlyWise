<script setup lang="ts">
import { nombreMes } from "~/shared/utils/mesObservado";
import { onMounted } from "vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import { formatearCantidad, formatearFechaHora } from "~/shared/utils/formato";
import { usePanelBts } from "../composables/usePanelBts";
import CorrespondenciasBts from "./CorrespondenciasBts.vue";

/** Con qué pestaña abrir, p. ej. al llegar para ver una carga en curso. */
defineProps<{ pestanaInicial?: "cargas" | "configuracion" }>();
/** La página rellena «configuracion» con la del servicio, que es de otra feature. */
defineSlots<{ configuracion?: () => unknown }>();
const { meses, errorMeses, cargas, actualizar } = usePanelBts();
const { estado, cargas: historial, cargando, guardando, error, reintentar } = cargas;

onMounted(actualizar);
</script>

<template>
  <PanelFuente
    nombre="BTS"
    ocultar-exito
    :pestana-inicial="pestanaInicial"
    :estado="estado"
    :error="error"
    :cargando="cargando"
    :guardando="guardando"
    @actualizar="actualizar"
    @reintentar="reintentar"
  >
    <template #importar>
      <!-- Un solo diálogo de carga: el de Cargas. -->
      <UButton color="neutral" variant="outline" icon="i-lucide-download" to="/admin?cargar=BTS" data-testid="importar-bts">Cargar mes</UButton>
    </template>

    <template #datos>
      <UAlert v-if="errorMeses" color="error" variant="subtle" :description="errorMeses" role="alert" />
      <ul v-else-if="meses.length" class="divide-y divide-border-subtle text-sm" aria-label="Meses publicados de BTS">
        <li v-for="mes in meses" :key="mes.periodo" class="flex flex-wrap justify-between gap-2 py-2">
          <ULink :to="{ path: '/admin/vuelos', query: { periodo: mes.periodo } }" class="font-medium underline underline-offset-4" :aria-label="`Ver vuelos de ${nombreMes(mes.periodo).toLowerCase()}`">
            {{ nombreMes(mes.periodo) }}
          </ULink>
          <span class="text-text-muted">
            {{ formatearCantidad(mes.filas) }} operaciones · {{ formatearCantidad(mes.descartadas) }} descartadas · publicado {{ formatearFechaHora(mes.publicadoEn) }}
          </span>
        </li>
      </ul>
      <UEmpty v-else variant="naked" icon="i-lucide-calendar-x" title="Todavía no hay meses publicados" />
    </template>

    <template #cargas>
      <p class="text-sm text-text-muted">Cada carga trae un mes completo de operaciones domésticas de EE. UU.</p>
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" @reintentar="reintentar" />
    </template>

    <template #vinculaciones><CorrespondenciasBts /></template>
    <template v-if="$slots.configuracion" #configuracion><slot name="configuracion" /></template>
  </PanelFuente>
</template>
