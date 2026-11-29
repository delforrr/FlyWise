<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import TablaPaginada from "~/shared/components/data/TablaPaginada.vue";
import { usePaisesAdministracion } from "~/features/catalog/composables/usePaisesAdministracion";
import type { PaisAdministracion } from "~/features/catalog/services/paisesService";

definePageMeta({ layout: "admin" });
useSeoMeta({ title: "Países · FlyWise" });

const { paises, total, pagina, limite, busqueda, cargando, error, cargar } =
  usePaisesAdministracion();
const columnas: TableColumn<PaisAdministracion>[] = [
  { accessorKey: "nombre", header: "País" },
  { accessorKey: "codigoIso", header: "ISO" },
  { accessorKey: "cantidadAeropuertos", header: "Aeropuertos vigentes", meta: { class: { th: "text-right", td: "text-right tabular-nums" } } },
  { accessorKey: "cantidadAerolineas", header: "Aerolíneas vigentes", meta: { class: { th: "text-right", td: "text-right tabular-nums" } } },
];
onMounted(cargar);
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="text-2xl font-semibold">Países</h1>
      <p class="mt-1 text-sm text-text-muted">
        Llegan con la importación de catálogos. Aeropuertos y aerolíneas los eligen desde su formulario.
      </p>
    </header>
    <TablaPaginada
      v-model:pagina="pagina"
      :filas="paises"
      :columnas="columnas"
      :total="total"
      :por-pagina="limite"
      :cargando="cargando"
      :error="error"
      unidad="países"
      titulo="Países del catálogo"
      :vacio="{ titulo: 'Sin países', descripcion: 'Probá con otra búsqueda.' }"
      @reintentar="cargar"
    >
      <template #encabezado>
        <div class="flex flex-wrap gap-3">
          <UInput v-model="busqueda" icon="i-lucide-search" placeholder="Buscar por nombre o ISO…" aria-label="Buscar países" class="min-w-48 flex-1" />
          <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" aria-label="Actualizar países" :loading="cargando" @click="cargar" />
        </div>
      </template>
      <template #codigoIso-cell="{ row }">{{ row.original.codigoIso ?? "—" }}</template>
    </TablaPaginada>
  </div>
</template>
