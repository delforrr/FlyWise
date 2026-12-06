<script setup lang="ts">
import type { LlegadasDestino } from "../types/turismo";
import { LISTADOS_VISIBLES, periodoLlegadas } from "../utils/presentacionTurismo";

/** Llegadas directas a la ciudad: el par buscado en el mapa primero y destacado, luego por OTP-15. */
const props = defineProps<{ llegadas: LlegadasDestino; ciudad: string }>();
const verTodas = ref(false);
const visibles = computed(() => (verTodas.value ? props.llegadas.llegadas : props.llegadas.llegadas.slice(0, LISTADOS_VISIBLES)));
const ocultas = computed(() => Math.max(0, props.llegadas.llegadas.length - LISTADOS_VISIBLES));
const destacada = computed(() => props.llegadas.llegadas.find((l) => l.destacada) ?? null);
const mes = computed(() => periodoLlegadas(props.llegadas.periodo));
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-xs text-text-muted">
        {{ llegadas.llegadas.length }} orígenes con vuelo directo.
        <template v-if="mes">Puntualidad OTP-15 de {{ mes }}.</template>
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
