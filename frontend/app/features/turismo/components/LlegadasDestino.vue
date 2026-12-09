<script setup lang="ts">
import type { LlegadasDestino } from "../types/turismo";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
import { useContador } from "../composables/useContador";
import { LISTADOS_VISIBLES, periodoLlegadas } from "../utils/presentacionTurismo";

/** Llegadas directas a la ciudad: el par buscado en el mapa primero y destacado, luego por OTP-15. */
const props = defineProps<{ llegadas: LlegadasDestino; ciudad: string }>();
const verTodas = ref(false);
const visibles = computed(() => (verTodas.value ? props.llegadas.llegadas : props.llegadas.llegadas.slice(0, LISTADOS_VISIBLES)));
const ocultas = computed(() => Math.max(0, props.llegadas.llegadas.length - LISTADOS_VISIBLES));
const destacada = computed(() => props.llegadas.llegadas.find((l) => l.destacada) ?? null);
const mes = computed(() => periodoLlegadas(props.llegadas.periodo));
const cantidad = useContador(() => props.llegadas.llegadas.length);
/** Ancho del medidor: el OTP-15 publicado, acotado por si llega fuera de rango. */
const ancho = (otp15: number) => `${Math.min(Math.max(otp15, 0), 100)}%`;
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-text-muted">
        <span class="font-semibold tabular-nums text-text-main">{{ cantidad }}</span> orígenes con vuelo directo.
        <template v-if="mes">Puntualidad de {{ mes }}.</template>
        <template v-else>Todavía no hay puntualidad publicada.</template>
      </p>
      <UButton to="/explorar" size="xs" variant="subtle" color="primary" icon="i-lucide-map" label="Volver al mapa" />
    </div>
    <p v-if="llegadas.origen && !destacada" class="text-xs text-warning">
      No hay vuelo directo desde {{ llegadas.origen }} a {{ ciudad }} en el catálogo.
    </p>
    <ul id="lista-llegadas" class="space-y-1.5">
      <li
        v-for="llegada in visibles"
        :key="`${llegada.origenId}-${llegada.destinoId}`"
        class="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2"
        :class="llegada.destacada ? 'border-primary bg-primary/10' : 'border-border-subtle/70 bg-surface-base/60'"
      >
        <div class="min-w-0">
          <p class="text-sm font-semibold text-text-main">
            <span class="font-mono">{{ llegada.origenIata ?? "—" }} → {{ llegada.destinoIata }}</span>
            <UBadge v-if="llegada.destacada" color="primary" variant="solid" size="sm" class="ms-2">Tu ruta</UBadge>
          </p>
          <p class="truncate text-xs text-text-muted">
            {{ [llegada.origenCiudad ?? llegada.origenNombre, llegada.origenPais].join(", ") }}
            · {{ llegada.aerolineas }} {{ llegada.aerolineas === 1 ? "aerolínea" : "aerolíneas" }}
          </p>
        </div>
        <OtpBadge :nivel="llegada.nivel" :otp15="llegada.otp15" />
        <div class="basis-full" aria-hidden="true">
          <div
            class="h-1.5 overflow-hidden rounded-full"
            :class="llegada.otp15 === null ? 'border border-dashed border-border-subtle' : 'bg-border-subtle/50'"
          >
            <div
              v-if="llegada.otp15 !== null"
              class="medidor-otp h-full rounded-full"
              :class="PRESENTACION_NIVEL[llegada.nivel].punto"
              :style="{ width: ancho(llegada.otp15) }"
            />
          </div>
        </div>
      </li>
    </ul>
    <UButton
      v-if="ocultas > 0"
      size="xs"
      variant="subtle"
      color="neutral"
      :icon="verTodas ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      :label="verTodas ? 'Ver menos' : `Ver todas (${llegadas.llegadas.length})`"
      :aria-expanded="verTodas"
      aria-controls="lista-llegadas"
      @click="verTodas = !verTodas"
    />
  </div>
</template>

<style scoped>
/* El medidor se llena al entrar en pantalla: muestra el valor como una longitud que crece. */
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .medidor-otp {
      transform-origin: left;
      animation: medidor-llenar linear both;
      animation-timeline: view();
      animation-range: entry 10% cover 30%;
    }
  }
}
@keyframes medidor-llenar {
  from {
    transform: scaleX(0);
  }
}
</style>
