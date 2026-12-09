<script setup lang="ts">
import type { FichaDestino } from "../types/turismo";

/** Cabecera de la ficha: nombre, aeropuertos, portada de Commons con su atribución e introducción. */
const props = defineProps<{ ficha: FichaDestino | null; iata: string }>();
const portada = computed(() => props.ficha?.portada ?? null);
const guia = computed(() => props.ficha?.guia ?? null);
</script>

<template>
  <header id="resumen" class="scroll-mt-28 overflow-hidden rounded-2xl border border-border-subtle bg-surface-card/80 shadow-xs">
    <figure v-if="portada" class="relative">
      <img
        :src="portada.url"
        :width="portada.ancho ?? undefined"
        :height="portada.alto ?? undefined"
        alt=""
        class="h-40 w-full object-cover sm:h-56"
        loading="eager"
        decoding="async"
      >
      <figcaption class="absolute bottom-0 right-0 max-w-full truncate rounded-tl-lg bg-black/55 px-2 py-0.5 text-3xs text-white">
        Foto: <a :href="portada.pagina" target="_blank" rel="noopener noreferrer" class="underline">{{ portada.autor ?? "Wikimedia Commons" }}</a>
        <template v-if="portada.licencia">
          ·
          <a v-if="portada.licenciaUrl" :href="portada.licenciaUrl" target="_blank" rel="noopener noreferrer license" class="underline">{{ portada.licencia }}</a>
          <span v-else>{{ portada.licencia }}</span>
        </template>
      </figcaption>
    </figure>
    <div v-else-if="!ficha" class="h-40 sm:h-56"><USkeleton class="h-full w-full rounded-none" /></div>

    <div class="space-y-3 p-4 sm:p-5">
      <div v-if="ficha">
        <p class="font-mono text-xs text-text-muted">{{ ficha.ciudad.pais }}</p>
        <h1 class="font-display text-2xl font-bold text-text-main sm:text-3xl">{{ ficha.ciudad.nombre }}</h1>
        <ul class="mt-2 flex flex-wrap gap-1.5" aria-label="Aeropuertos de la ciudad">
          <li v-for="aeropuerto in ficha.ciudad.aeropuertos" :key="aeropuerto.iata">
            <UBadge color="neutral" variant="subtle" size="sm" class="font-mono">
              {{ aeropuerto.iata }} · {{ aeropuerto.nombre }}
            </UBadge>
          </li>
        </ul>
      </div>
      <div v-else role="status" class="space-y-2">
        <span class="sr-only">Cargando el destino {{ iata }}…</span>
        <USkeleton class="h-3 w-24" />
        <USkeleton class="h-8 w-64" />
      </div>

      <template v-if="guia">
        <p v-if="guia.idioma === 'en'" class="flex items-center gap-1.5 text-xs text-warning">
          <UIcon name="i-lucide-languages" class="size-4" aria-hidden="true" />
          No hay guía en español para este destino: el contenido está en inglés.
        </p>
        <p v-if="guia.introduccion" :lang="guia.idioma" class="text-sm leading-relaxed text-text-main/90">{{ guia.introduccion }}</p>
      </template>
      <p v-else-if="ficha?.errores.includes('guia')" role="alert" class="text-sm text-error">
        La guía de viaje no respondió; el resto de la información sigue disponible.
      </p>
      <p v-else-if="ficha" class="text-sm text-text-muted">Este destino todavía no tiene guía de viaje en Wikivoyage.</p>
    </div>
  </header>
</template>
