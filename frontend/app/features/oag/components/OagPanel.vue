<script setup lang="ts">
import { onMounted } from "vue";
import HistorialCargas from "~/shared/components/fuente/HistorialCargas.vue";
import PanelFuente from "~/shared/components/fuente/PanelFuente.vue";
import { formatearCantidad } from "~/shared/utils/formato";
import { useOag } from "../composables/useOag";
import OagDatos from "./OagDatos.vue";

const { filtros, listado, cargas, bloqueo, sinReconocer, errorVinculos, iniciar, actualizar } = useOag();
const { registros, total, pagina, cargando: cargandoDatos, error: errorDatos } = listado;
const { estado, cargas: historial, cargando, guardando, error, ejecutar, reintentar } = cargas;

onMounted(iniciar);
</script>

<template>
  <PanelFuente
    nombre="OAG"
    :estado="estado"
    :error="error"
    :cargando="cargando"
    :guardando="guardando"
    @actualizar="actualizar"
    @reintentar="reintentar"
  >
    <template #configurar>
      <UButton color="neutral" variant="outline" to="/admin/servicios">Configurar</UButton>
    </template>
    <template #importar>
      <UButton color="neutral" icon="i-lucide-download" :disabled="guardando || cargando || !!bloqueo" @click="ejecutar()">Importar</UButton>
    </template>

    <template #datos>
      <OagDatos
        v-model="filtros"
        :filas="registros"
        :total="total"
        :pagina="pagina"
        :cargando="cargandoDatos"
        :error="errorDatos"
        @consultar="listado.reiniciar()"
        @pagina="listado.irAPagina"
      />
    </template>

    <template #cargas>
      <p class="text-sm text-text-muted">Importar carga el último mes cerrado de los tramos configurados en Servicios.</p>
      <UAlert v-if="bloqueo" color="warning" variant="subtle" icon="i-lucide-triangle-alert" :description="bloqueo" />
      <HistorialCargas :cargas="historial" :cargando="cargando" :guardando="guardando" @reintentar="reintentar" />
    </template>

    <template #vinculaciones>
      <p class="max-w-prose text-sm text-text-muted">Códigos de aerolínea que la última carga no encontró en el catálogo.</p>
      <UAlert v-if="errorVinculos" color="error" variant="subtle" :description="errorVinculos" role="alert" />
      <ul v-else-if="sinReconocer.length" class="divide-y divide-border-subtle text-sm" aria-label="Códigos sin reconocer">
        <li v-for="fila in sinReconocer" :key="fila.codigo" class="py-2">
          <span class="font-medium">{{ fila.codigo }}</span> · {{ formatearCantidad(fila.filas) }} filas
        </li>
      </ul>
      <UEmpty v-else variant="naked" icon="i-lucide-link" title="No hay códigos sin reconocer" />
    </template>
  </PanelFuente>
</template>
