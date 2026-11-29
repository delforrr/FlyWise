<script setup lang="ts">
import type { TableColumn } from "@nuxt/ui";
import { LIMITE_EUROCONTROL } from "../services/eurocontrolService";
import type { Indicador } from "../types/eurocontrol";
import { contador, porcentaje } from "../utils/presentacionEurocontrol";

defineProps<{ indicadores: Indicador[]; total: number; pagina: number; cargando: boolean }>();
const emit = defineEmits<{ pagina: [numero: number] }>();

const numerica = { class: { th: "text-right", td: "text-right tabular-nums" } };
const columnas: TableColumn<Indicador>[] = [
  { id: "entidad", header: "Entidad" },
  { id: "periodo", header: "Período observado", meta: { class: { td: "whitespace-nowrap" } } },
  { id: "llegada", header: "Llegada puntual", cell: ({ row }) => porcentaje(row.original.valores.ARR_PUN), meta: numerica },
  { id: "salida", header: "Salida puntual", cell: ({ row }) => porcentaje(row.original.valores.DEP_PUN), meta: numerica },
  { id: "arribosPuntuales", header: "Arribos puntuales", cell: ({ row }) => contador(row.original, "ARR_PUNCTUAL"), meta: numerica },
  { id: "arribosProgramados", header: "Arribos programados", cell: ({ row }) => contador(row.original, "ARR_SCHED"), meta: numerica },
  { id: "noOperadas", header: "Programaciones no operadas", cell: ({ row }) => contador(row.original, "MISSING_SCHED"), meta: numerica },
];
</script>

<template>
  <UTable :data="indicadores" :columns="columnas" class="rounded border border-border-subtle">
    <template #entidad-cell="{ row: { original: fila } }">
      {{ fila.nombre }}
      <span class="block text-xs text-text-muted">
        {{ fila.entidad }} · {{ fila.ambito }}<template v-if="fila.valores.RANK != null"> · Puesto {{ fila.valores.RANK }}</template>
      </span>
    </template>
    <template #periodo-cell="{ row: { original: fila } }">{{ fila.granularidad }} · {{ fila.desde }} — {{ fila.hasta }}</template>
  </UTable>
  <div class="flex flex-wrap items-center justify-between gap-3 text-sm">
    <p>{{ total }} indicadores · Página {{ pagina }}</p>
    <UPagination
      v-if="total > LIMITE_EUROCONTROL"
      :page="pagina"
      :total="total"
      :items-per-page="LIMITE_EUROCONTROL"
      :disabled="cargando"
      @update:page="emit('pagina', $event)"
    />
  </div>
  <UCollapsible class="border-t border-border-subtle pt-3 text-sm">
    <UButton variant="link" color="neutral" class="p-0">EUROCONTROL — atribución, metodología y contadores nativos</UButton>
    <template #content>
      <p class="py-2">{{ indicadores[0]!.atribucion }} · Actualizado {{ indicadores[0]!.actualizadoEn }}</p>
      <a :href="indicadores[0]!.uri" target="_blank" rel="noopener noreferrer" class="underline">Archivo oficial</a>
      <p class="whitespace-pre-wrap py-3">{{ indicadores[0]!.aviso }}</p>
      <ul class="space-y-1">
        <li v-for="(fila, indice) in indicadores[0]!.metodologia" :key="indice">{{ fila.join(" — ") }}</li>
      </ul>
      <UCollapsible v-for="fila in indicadores" :key="`${fila.entidad}-${fila.granularidad}-${fila.hasta}`" class="mt-2">
        <UButton variant="link" color="neutral" class="p-0">{{ fila.entidad }} · {{ fila.granularidad }} · {{ fila.hasta }} — valores publicados</UButton>
        <template #content>
          <dl class="grid grid-cols-2 gap-x-4">
            <template v-for="(valor, clave) in fila.valores" :key="clave">
              <dt>{{ clave }}</dt>
              <dd class="text-right tabular-nums">{{ valor ?? "—" }}</dd>
            </template>
          </dl>
        </template>
      </UCollapsible>
    </template>
  </UCollapsible>
</template>
