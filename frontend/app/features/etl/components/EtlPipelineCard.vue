<script setup lang="ts">
import type { ProcesoEtl } from "../types/etl";
import AccionesFuente from "./AccionesFuente.vue";
import { rutaDatos } from "../utils/accionFuente";
import type { AccionFuente } from "../utils/accionFuente";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";

interface Props {
  proceso: ProcesoEtl;
}

defineProps<Props>();

const emit = defineEmits<{ accion: [tipo: AccionFuente, proceso: ProcesoEtl] }>();
</script>

<template>
  <UCard
    class="flex flex-col justify-between h-full bg-surface-card border-border-subtle border-t-white/30 dark:border-t-white/10 shadow-xs"
  >
    <!-- Cabecera de la tarjeta: Título, Fuente y Badge de Estado -->
    <div>
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3">
          <div
            class="w-10 h-10 rounded-lg border border-border-subtle bg-surface-accent flex items-center justify-center text-primary shrink-0"
          >
            <UIcon :name="proceso.icon" class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-base font-bold text-text-main leading-tight">
              <NuxtLink :to="rutaDatos(proceso)" class="underline-offset-4 hover:underline">{{ proceso.nombre }}</NuxtLink>
            </h3>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-xs font-medium text-text-muted">
                {{ proceso.proveedor }}
              </span>
            </div>
          </div>
        </div>

        <!-- Badges de Estado -->
        <div class="shrink-0">
          <EtlEstadoBadge :estado="proceso.estado" presentacion="tarjeta" />
        </div>
      </div>

      <!-- Explicación -->
      <p class="text-xs text-text-muted mt-3 line-clamp-2 leading-relaxed">
        {{ proceso.descripcion }}
      </p>

      <!-- Barra de Progreso (Visible cuando está corriendo o pausado) -->
      <div
        v-if="proceso.estado === 'running' || proceso.estado === 'pausado'"
        class="mt-4 pt-3 border-t border-border-subtle/60"
      >
        <div
          class="flex items-center justify-between text-xs mb-1.5 font-medium"
        >
          <span class="text-text-muted">Progreso de importación</span>
          <span class="font-mono tabular-nums text-text-main font-semibold">
            {{ proceso.progressPercent === null ? "Total pendiente" : `${proceso.progressPercent}%` }}
          </span>
        </div>
        <UProgress
          :model-value="proceso.progressPercent"
          color="primary"
          size="sm"
        />
        <p
          class="text-2xs text-text-dim mt-1.5 font-mono tabular-nums truncate"
        >
          {{ proceso.currentStepMessage }}
        </p>
      </div>
    </div>

    <template #footer>
      <AccionesFuente :proceso="proceso" @accion="(tipo, destino) => emit('accion', tipo, destino)" />
    </template>
  </UCard>
</template>
