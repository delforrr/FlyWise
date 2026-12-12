<script setup lang="ts">
import type { ListadoTuristico, SeccionGuia } from "../types/turismo";
import { LISTADOS_VISIBLES } from "../utils/presentacionTurismo";

/**
 * Una sección de la guía: los primeros listados (con su foto si la hay), «Ver todos» y la
 * prosa si no hay listados. «Ver en el mapa» lo resuelve la página.
 */
const props = defineProps<{ seccion: SeccionGuia; listaId: string }>();
const emit = defineEmits<{ "ver-en-mapa": [listado: ListadoTuristico] }>();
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
        class="flex gap-3 rounded-xl border border-border-subtle/70 bg-surface-base/60 p-3"
      >
        <a
          v-if="listado.imagen"
          :href="listado.imagen.pagina"
          target="_blank"
          rel="noopener noreferrer"
          class="listado-foto relative size-20 shrink-0 overflow-hidden rounded-lg bg-surface-accent sm:size-24"
          :title="`Foto: ${listado.imagen.autor ?? 'Wikimedia Commons'}${listado.imagen.licencia ? ` · ${listado.imagen.licencia}` : ''}`"
        >
          <NuxtImg
            :src="listado.imagen.url"
            width="96"
            height="96"
            sizes="96px"
            fit="cover"
            alt=""
            loading="lazy"
            decoding="async"
            class="size-full object-cover"
          />
          <span class="sr-only">Foto de {{ listado.nombre }} en Wikimedia Commons ({{ listado.imagen.autor ?? "autor sin dato" }})</span>
        </a>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-semibold text-text-main">
            <a
              v-if="listado.url"
              :href="listado.url"
              target="_blank"
              rel="noopener noreferrer"
              class="hover:text-primary underline-offset-2 hover:underline"
            >{{ listado.nombre }}<span class="sr-only"> (abre el sitio en otra pestaña)</span></a>
            <span v-else>{{ listado.nombre }}</span>
          </p>
          <p v-if="listado.descripcion" class="mt-1 line-clamp-4 text-xs leading-relaxed text-text-muted">{{ listado.descripcion }}</p>
          <UButton
            v-if="listado.lat !== null && listado.lon !== null"
            size="xs"
            variant="link"
            color="primary"
            icon="i-lucide-map-pin"
            label="Ver en el mapa"
            class="mt-1 px-0"
            @click="emit('ver-en-mapa', listado)"
          />
        </div>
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

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .listado-foto img {
    transition: transform 400ms cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  .listado-foto:hover img,
  .listado-foto:focus-visible img {
    transform: scale(1.06);
  }
}
</style>
