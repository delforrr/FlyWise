<script setup lang="ts">
import type { CiudadIndice } from "../types/turismo";

/** Ciudad del índice de destinos; enlaza a su ficha. */
defineProps<{ ciudad: CiudadIndice }>();
</script>

<template>
  <NuxtLink
    :to="`/destinos/${ciudad.iata}`"
    class="group flex h-full flex-col gap-1 rounded-xl border border-border-subtle bg-surface-card/80 p-3.5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
  >
    <span class="flex items-center justify-between gap-2">
      <span class="font-display text-base font-semibold text-text-main group-hover:text-primary">{{ ciudad.ciudad }}</span>
      <span class="font-mono text-xs text-text-muted">{{ ciudad.iata }}</span>
    </span>
    <span class="text-xs text-text-muted">{{ ciudad.pais }}</span>
    <span class="mt-auto pt-1 text-2xs text-text-muted">
      {{ ciudad.aeropuertos.map((a) => a.iata).join(" · ") }} · {{ ciudad.cantidadRutas }} rutas
    </span>
  </NuxtLink>
</template>
