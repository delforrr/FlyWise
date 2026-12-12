<script setup lang="ts">
import type { FichaDestino } from "../types/turismo";
import { estadoBloque, partirIntroduccion } from "../utils/presentacionTurismo";
import BloqueFicha from "./BloqueFicha.vue";

/**
 * Resumen de la ciudad: la primera oración de la guía como bajada y el resto como texto,
 * recortado a unas líneas cuando es largo. Es el destino del enlace «Resumen» del índice.
 */
const props = defineProps<{ ficha: FichaDestino | null }>();

/** Desde este largo el resto se recorta y aparece «Leer más». */
const LARGO_RECORTE = 360;

const guia = computed(() => props.ficha?.guia ?? null);
const partes = computed(() =>
  guia.value?.introduccion ? partirIntroduccion(guia.value.introduccion, guia.value.idioma) : null,
);
const largo = computed(() => (partes.value?.resto.length ?? 0) > LARGO_RECORTE);
const completo = ref(false);
const estado = computed(() => estadoBloque(props.ficha, "guia", !partes.value));
const mensajeVacio = computed(() =>
  guia.value ? "La guía de este destino no tiene introducción." : "Este destino todavía no tiene guía de viaje en Wikivoyage.",
);
</script>

<template>
  <BloqueFicha
    id="resumen"
    titulo="Resumen"
    icono="i-lucide-info"
    :estado="estado"
    :mensaje-vacio="mensajeVacio"
    mensaje-error="La guía de viaje no respondió; el resto de la información sigue disponible."
  >
    <div v-if="partes && guia" :lang="guia.idioma" class="max-w-prose space-y-3">
      <p v-if="guia.idioma === 'en'" lang="es" class="flex items-center gap-1.5 text-xs text-warning">
        <UIcon name="i-lucide-languages" class="size-4" aria-hidden="true" />
        No hay guía en español para este destino: el contenido está en inglés.
      </p>
      <p v-if="partes.destacado" class="text-pretty font-display text-lg font-medium leading-snug text-text-main sm:text-xl">
        {{ partes.destacado }}
      </p>
      <p
        v-if="partes.resto"
        id="resumen-texto"
        class="text-pretty text-sm leading-relaxed text-text-muted sm:text-base"
        :class="{ 'line-clamp-4': largo && !completo }"
      >
        {{ partes.resto }}
      </p>
      <UButton
        v-if="largo"
        size="xs"
        variant="link"
        color="primary"
        class="px-0"
        :label="completo ? 'Leer menos' : 'Leer más'"
        :trailing-icon="completo ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :aria-expanded="completo"
        aria-controls="resumen-texto"
        @click="completo = !completo"
      />
    </div>
    <template v-if="guia" #fuente>
      Fuente: <a :href="guia.url" target="_blank" rel="noopener noreferrer" class="underline">Wikivoyage — {{ guia.titulo }}</a>
      · <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer license" class="underline">{{ guia.licencia }}</a>
    </template>
  </BloqueFicha>
</template>
