<script setup lang="ts">
import OtpBadge from "~/shared/components/hud/OtpBadge.vue";
import type { GrupoNivel } from "~/shared/utils/nivelOtp";

/** Qué significa cada color del mapa. Compartida por la leyenda de escritorio y la móvil. */
const filas: { nivel: GrupoNivel; descripcion: string }[] = [
  { nivel: "ALTA", descripcion: "Alta puntualidad" },
  { nivel: "MEDIA", descripcion: "Puntualidad moderada" },
  { nivel: "BAJA", descripcion: "Baja puntualidad, incluye 0 %" },
  { nivel: "SIN_DATOS", descripcion: "Sin vuelos medibles publicados en el mes" },
];
</script>

<template>
  <div>
    <ul class="flex flex-col gap-2" aria-label="Niveles de puntualidad OTP-15">
      <li v-for="fila in filas" :key="fila.nivel" class="flex items-center justify-between gap-3">
        <OtpBadge :nivel="fila.nivel" class="shrink-0" />
        <span class="text-right text-xs leading-tight text-text-muted">{{ fila.descripcion }}</span>
      </li>
    </ul>
    <p class="mt-3 border-t border-border-subtle/60 pt-2 text-xs leading-snug text-text-muted">
      OTP-15: vuelos que llegan hasta 15 min después del horario programado.
    </p>
  </div>
</template>
