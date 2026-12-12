<script setup lang="ts">
import { onMounted } from "vue";
import DatosTramos from "~/shared/components/fuente/DatosTramos.vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import SelectorMes from "~/shared/components/fuente/SelectorMes.vue";
import { usePanelAnacBrasil } from "../composables/usePanelAnacBrasil";

/** La página rellena «configuracion» con la del servicio, que es de otra feature. */
defineSlots<{ configuracion: () => unknown }>();
const { cargas, filtros, listado, mes, actualizar, cargarMes } = usePanelAnacBrasil();
const { registros, total, pagina, cargando: cargandoDatos, error: errorDatos } = listado;
const { estado, cargas: historial, cargando, guardando, error, enCurso, reintentar } = cargas;

onMounted(actualizar);
</script>

<template>
  <PanelFuente
    nombre="ANAC Brasil"
    ocultar-exito
    :estado="estado"
    :error="error"
    :cargando="cargando"
    :guardando="guardando"
    @actualizar="actualizar"
    @reintentar="reintentar"
  >
    <template #importar>
      <div class="flex items-center gap-2">
        <div class="w-40"><SelectorMes v-model="mes" label="Mes del VRA a cargar" /></div>
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-download"
          :loading="guardando"
          :disabled="enCurso"
          data-testid="importar-anac-brasil"
          @click="cargarMes"
        >Cargar mes</UButton>
      </div>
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
      <p class="text-sm text-text-muted">
        Cada carga trae un mes completo del VRA (Voo Regular Ativo): los vuelos regulares de pasajeros desde, hacia y dentro de Brasil.
        ANAC publica cada mes hacia fines del siguiente.
      </p>
      <h3 class="text-sm font-semibold">Cargas</h3>
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" @reintentar="reintentar" />
    </template>

    <template #vinculaciones>
      <p class="text-sm text-text-muted">
        El VRA identifica aeródromos y empresas por código ICAO, que se resuelven directo contra el catálogo: no hay códigos para vincular.
        Los vuelos con un código que el catálogo no tiene quedan entre los descartes de cada carga, con el código que falta.
      </p>
    </template>
    <template #configuracion><slot name="configuracion" /></template>
  </PanelFuente>
</template>
