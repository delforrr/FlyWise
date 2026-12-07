<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { ref } from "vue";
import ConfiguracionServicioModal from "~/features/etl/components/ConfiguracionServicioModal.vue";
import type { ValorServicio } from "~/features/etl/types/configuracionServicio";
import { EUROCONTROL } from "~/features/etl/utils/proveedoresServicio";
import type { AccionFuente, CambiosFuente } from "../services/eurocontrolService";
import type { Fuente, ProductoEurocontrol } from "../types/eurocontrol";
import { NOMBRE_PRODUCTO } from "../utils/presentacionEurocontrol";

defineProps<{
  fuentes: Fuente[];
  /** Persiste los cambios de una fuente; si rechaza, el asistente queda abierto. */
  guardar: (producto: ProductoEurocontrol, cambios: CambiosFuente) => Promise<void>;
}>();
const emit = defineEmits<{ accion: [fuente: Fuente, accion: AccionFuente] }>();

const configurando = ref<Fuente | null>(null);
const PROVEEDORES = [EUROCONTROL];
const valorDe = ({ producto, nombre, expresionCron, zonaHoraria, pausado }: Fuente): ValorServicio => ({
  proveedor: EUROCONTROL.id, nombre: nombre || NOMBRE_PRODUCTO[producto], parametros: {}, expresionCron, zonaHoraria, pausado,
});

const columnas: TableColumn<Fuente>[] = [
  { id: "fuente", header: "Fuente" },
  { id: "programacion", header: "Programación" },
  { id: "ejecucion", header: "Última ejecución" },
  { id: "acciones", header: "Acciones" },
];
</script>

<template>
  <UTable
    :data="fuentes"
    :columns="columnas"
    caption="Cargas mensuales de EUROCONTROL"
    class="rounded border border-border-subtle"
    :ui="{ caption: 'p-3 text-left font-medium', base: 'max-sm:table-fixed max-sm:text-xs', th: 'max-sm:px-1.5', td: 'max-sm:px-1.5' }"
  >
    <template #fuente-cell="{ row: { original: fuente } }">{{ NOMBRE_PRODUCTO[fuente.producto] }}</template>
    <template #programacion-cell="{ row: { original: fuente } }">{{ fuente.pausado ? "Pausada" : `${fuente.expresionCron} · ${fuente.zonaHoraria}` }}</template>
    <template #ejecucion-cell="{ row: { original: fuente } }">
      {{ fuente.ultimaEjecucion?.estado ?? "Sin ejecuciones" }}
      <span v-if="fuente.ultimaEjecucion" class="block text-xs text-text-muted">
        {{ fuente.ultimaEjecucion.filasProcesadas }} indicadores · {{ fuente.ultimaEjecucion.filasDescartadas }} descartes
      </span>
      <span v-if="fuente.ultimaEjecucion?.mensajeError" class="block wrap-anywhere text-error">{{ fuente.ultimaEjecucion.mensajeError }}</span>
    </template>
    <template #acciones-cell="{ row: { original: fuente } }">
      <div class="flex flex-wrap gap-2">
        <UButton color="neutral" variant="ghost" class="underline" @click="emit('accion', fuente, 'importar')">Importar ahora</UButton>
        <UButton color="neutral" variant="ghost" class="underline" @click="emit('accion', fuente, 'pausar')">
          {{ fuente.pausado ? "Programar" : "Pausar" }}
        </UButton>
        <UButton color="neutral" variant="ghost" class="underline" @click="configurando = fuente">Configurar</UButton>
        <UButton
          v-if="fuente.ultimaEjecucion?.estado === 'failed'"
          color="neutral"
          variant="ghost"
          class="underline"
          @click="emit('accion', fuente, 'reintentar')"
        >
          Reintentar
        </UButton>
      </div>
    </template>
  </UTable>
  <ConfiguracionServicioModal
    v-if="configurando"
    :proveedores="PROVEEDORES"
    :servicio="valorDe(configurando)"
    fijar-proveedor
    :guardar="({ nombre, expresionCron, zonaHoraria, pausado }) => guardar(configurando!.producto, { nombre, expresionCron, zonaHoraria, pausado })"
    @close="configurando = null"
  />
</template>
