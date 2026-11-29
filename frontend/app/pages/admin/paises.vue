<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { usePaisesAdministracion } from "~/features/paises/composables/usePaisesAdministracion";
import type { PaisAdministracion } from "~/features/paises/services/paisesService";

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
    <UCard>
      <template #header>
        <div class="flex flex-wrap gap-3">
          <UInput v-model="busqueda" icon="i-lucide-search" placeholder="Buscar por nombre o ISO…" aria-label="Buscar países" class="min-w-48 flex-1" />
          <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" aria-label="Actualizar países" :loading="cargando" @click="cargar" />
        </div>
      </template>
      <UAlert v-if="error" color="error" :description="error" role="alert">
        <template #actions><UButton variant="outline" color="neutral" @click="cargar">Reintentar</UButton></template>
      </UAlert>
      <UEmpty
        v-else-if="!cargando && !paises.length"
        variant="naked"
        icon="i-lucide-search-x"
        title="Sin países"
        description="Probá con otra búsqueda."
      />
      <UTable v-else :data="paises" :columns="columnas" :loading="cargando">
        <template #codigoIso-cell="{ row }">{{ row.original.codigoIso ?? "—" }}</template>
      </UTable>
      <template v-if="total" #footer>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-sm text-text-muted">{{ total }} países</span>
          <UPagination v-model:page="pagina" :total="total" :items-per-page="limite" :disabled="cargando" />
        </div>
      </template>
    </UCard>
  </div>
</template>
