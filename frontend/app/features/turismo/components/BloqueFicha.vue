<script setup lang="ts">
import { useRevelar } from "../composables/useRevelar";
import type { EstadoBloque } from "../utils/presentacionTurismo";

/** Bloque de la ficha con sus estados de carga, error y vacío; el contenido va en el slot. */
const props = defineProps<{
  id: string;
  titulo: string;
  icono: string;
  estado: EstadoBloque;
  mensajeVacio: string;
  mensajeError?: string;
}>();
const tituloId = computed(() => `${props.id}-titulo`);
const seccion = ref<HTMLElement | null>(null);
const oculto = useRevelar(seccion);
</script>

<template>
  <section
    :id="id"
    ref="seccion"
    :aria-labelledby="tituloId"
    :aria-busy="estado === 'cargando'"
    :class="{ 'is-oculto': oculto }"
    class="bloque-ficha scroll-mt-28 rounded-2xl border border-border-subtle bg-surface-card/80 p-4 sm:p-5 shadow-xs"
  >
    <h2 :id="tituloId" class="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-text-main">
      <UIcon :name="icono" class="size-5 text-primary" aria-hidden="true" />
      {{ titulo }}
      <slot name="titulo" />
    </h2>
    <div v-if="estado === 'cargando'" class="space-y-2" role="status">
      <span class="sr-only">Cargando {{ titulo.toLowerCase() }}…</span>
      <USkeleton class="h-4 w-3/4" />
      <USkeleton class="h-4 w-2/3" />
      <USkeleton class="h-4 w-1/2" />
    </div>
    <p v-else-if="estado === 'error'" role="alert" class="flex items-start gap-2 text-sm text-error">
      <UIcon name="i-lucide-circle-alert" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {{ mensajeError ?? "La fuente no respondió. El resto de la página sigue disponible; probá recargar más tarde." }}
    </p>
    <slot v-if="estado === 'error'" name="accion-error" />
    <p v-else-if="estado === 'vacio'" class="text-sm text-text-muted">{{ mensajeVacio }}</p>
    <slot v-else />
    <footer v-if="estado === 'listo' && $slots.fuente" class="mt-4 border-t border-border-subtle/70 pt-2 text-2xs text-text-muted">
      <slot name="fuente" />
    </footer>
  </section>
</template>

<style scoped>
/* Cada bloque aparece al entrar en pantalla: sube y se funde, una vez (ver useRevelar). */
.bloque-ficha {
  transition:
    opacity 600ms cubic-bezier(0.2, 0.7, 0.2, 1),
    transform 600ms cubic-bezier(0.2, 0.7, 0.2, 1);
}
.bloque-ficha.is-oculto {
  opacity: 0;
  transform: translateY(2.5rem);
}
</style>
