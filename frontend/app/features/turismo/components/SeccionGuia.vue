<script setup lang="ts">
import type { SeccionGuia } from "../types/turismo";
import { LISTADOS_VISIBLES } from "../utils/presentacionTurismo";

/** Una sección de la guía: los primeros listados, «Ver todos» y la prosa si no hay listados. */
const props = defineProps<{ seccion: SeccionGuia; listaId: string }>();
const verTodos = ref(false);
const visibles = computed(() => (verTodos.value ? props.seccion.listados : props.seccion.listados.slice(0, LISTADOS_VISIBLES)));
const ocultos = computed(() => Math.max(0, props.seccion.listados.length - LISTADOS_VISIBLES));
</script>

<template>
  <div class="space-y-3">
    <ul v-if="seccion.listados.length" :id="listaId" class="grid gap-2 sm:grid-cols-2">
      <li
        v-for="listado in visibles"
        :key="listado.nombre"
        class="rounded-xl border border-border-subtle/70 bg-surface-base/60 p-3"
      >
        <p class="flex items-center gap-1.5 text-sm font-semibold text-text-main">
          <UIcon v-if="listado.lat !== null" name="i-lucide-map-pin" class="size-3.5 shrink-0 text-primary" aria-label="En el mapa" />
          <a
            v-if="listado.url"
            :href="listado.url"
            target="_blank"
            rel="noopener noreferrer"
            class="hover:text-primary underline-offset-2 hover:underline"
          >{{ listado.nombre }}<span class="sr-only"> (abre el sitio en otra pestaña)</span></a>
          <span v-else>{{ listado.nombre }}</span>
        </p>
        <p v-if="listado.descripcion" class="mt-1 text-xs leading-relaxed text-text-muted">{{ listado.descripcion }}</p>
      </li>
    </ul>
    <UButton
      v-if="ocultos > 0"
      size="xs"
      variant="subtle"
      color="neutral"
      :icon="verTodos ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      :label="verTodos ? 'Ver menos' : `Ver todos (${seccion.listados.length})`"
      :aria-expanded="verTodos"
      :aria-controls="listaId"
      @click="verTodos = !verTodos"
    />
    <p v-for="(parrafo, i) in seccion.parrafos" :key="i" class="text-sm leading-relaxed text-text-main/90">{{ parrafo }}</p>
  </div>
</template>
