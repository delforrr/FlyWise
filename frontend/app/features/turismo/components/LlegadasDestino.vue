<script setup lang="ts">
import type { LlegadasDestino } from "../types/turismo";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
import { useContador } from "../composables/useContador";
import { LISTADOS_VISIBLES, periodoLlegadas } from "../utils/presentacionTurismo";

/** Llegadas directas a la ciudad: el par buscado en el mapa primero y destacado, luego por OTP-15. */
const props = defineProps<{ llegadas: LlegadasDestino; ciudad: string }>();
/** Llegadas que suma cada «Ver más»: una ciudad grande tiene cientos y desplegarlas todas abruma. */
const PASO = 5;
const mostradas = ref(LISTADOS_VISIBLES);
const visibles = computed(() => props.llegadas.llegadas.slice(0, mostradas.value));
const ocultas = computed(() => Math.max(0, props.llegadas.llegadas.length - mostradas.value));
const siguientes = computed(() => Math.min(PASO, ocultas.value));
const ampliada = computed(() => mostradas.value > LISTADOS_VISIBLES);
const destacada = computed(() => props.llegadas.llegadas.find((l) => l.destacada) ?? null);
const mes = computed(() => periodoLlegadas(props.llegadas.periodo));
const numeroCantidad = useTemplateRef<HTMLElement>("numeroCantidad");
const cantidad = useContador(() => props.llegadas.llegadas.length, numeroCantidad);
/** Ancho del medidor: el OTP-15 publicado, acotado por si llega fuera de rango. */
const ancho = (otp15: number) => `${Math.min(Math.max(otp15, 0), 100)}%`;
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-text-muted">
        <span ref="numeroCantidad" class="font-semibold tabular-nums text-text-main">{{ cantidad }}</span> orígenes con vuelo directo.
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
    <div v-if="ocultas > 0 || ampliada" class="flex flex-wrap items-center gap-2">
      <UButton
        v-if="ocultas > 0"
        size="xs"
        variant="subtle"
        color="neutral"
        icon="i-lucide-chevron-down"
        :label="`Ver más (${siguientes})`"
        aria-controls="lista-llegadas"
        @click="mostradas += PASO"
      />
      <UButton
        v-if="ampliada"
        size="xs"
        variant="ghost"
        color="neutral"
        icon="i-lucide-chevron-up"
        label="Ver menos"
        aria-controls="lista-llegadas"
        @click="mostradas = LISTADOS_VISIBLES"
      />
      <span class="text-xs tabular-nums text-text-muted" aria-live="polite">
        {{ visibles.length }} de {{ llegadas.llegadas.length }}
      </span>
    </div>
  </div>
</template>

<style scoped>
/* El medidor se llena cuando el bloque aparece (ver useRevelar): el valor se lee como una
   longitud que crece. */
.medidor-otp {
  transform-origin: left;
  transition: transform 900ms cubic-bezier(0.2, 0.7, 0.2, 1) 250ms;
}
.is-oculto .medidor-otp {
  transform: scaleX(0);
}
@media (prefers-reduced-motion: reduce) {
  .medidor-otp {
    transition: none;
  }
}
</style>
