<script setup lang="ts">
import { onMounted } from "vue";
import DatosTramos from "~/shared/components/fuente/DatosTramos.vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import { usePanelBts } from "../composables/usePanelBts";
import CorrespondenciasBts from "./CorrespondenciasBts.vue";

/** La página rellena «configuracion» con la del servicio, que es de otra feature. */
defineSlots<{ configuracion: () => unknown }>();
const { cargas, filtros, listado, actualizar } = usePanelBts();
const { registros, total, pagina, cargando: cargandoDatos, error: errorDatos } = listado;
const { estado, cargas: historial, cargando, guardando, error, reintentar } = cargas;

onMounted(actualizar);
</script>

<template>
  <PanelFuente
    nombre="BTS"
    ocultar-exito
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
      <DatosTramos
        v-model="filtros"
        :filas="registros"
        :total="total"
        :pagina="pagina"
        :cargando="cargandoDatos"
        :error="errorDatos"
        @consultar="listado.reiniciar()"
        @reintentar="listado.cargar()"
        @pagina="listado.irAPagina"
      />
    </template>

    <template #cargas>
      <p class="text-sm text-text-muted">Cada carga trae un mes completo de operaciones domésticas de EE. UU.</p>
      <h3 class="text-sm font-semibold">Cargas</h3>
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" @reintentar="reintentar" />
    </template>

    <template #vinculaciones><CorrespondenciasBts /></template>
    <template #configuracion><slot name="configuracion" /></template>
  </PanelFuente>
</template>
