<script setup lang="ts">
import { formatearFechaHora } from "~/shared/utils/formato";
import type { ProcesoEtl } from "../types/etl";
import AccionesFuente from "./AccionesFuente.vue";
import { rutaFuente } from "../utils/accionFuente";
import type { AccionFuente } from "../utils/accionFuente";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";
import { estadoVisible } from "../utils/estadoEtl";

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
              <NuxtLink :to="rutaFuente(proceso)" class="underline-offset-4 hover:underline">{{ proceso.nombre }}</NuxtLink>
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
          <EtlEstadoBadge :estado="estadoVisible(proceso)" presentacion="tarjeta" />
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
          <span class=" tabular-nums text-text-main font-semibold">
            {{ proceso.progressPercent === null ? "Total pendiente" : `${proceso.progressPercent}%` }}
          </span>
        </div>
        <UProgress
          :model-value="proceso.progressPercent"
          color="primary"
          size="sm"
        />
        <p
          class="text-xs text-text-dim mt-1.5 tabular-nums truncate"
        >
          {{ proceso.currentStepMessage }}
        </p>
      </div>
      <p v-if="proceso.estado === 'espera'" class="mt-4 flex items-center gap-1.5 border-t border-border-subtle/60 pt-3 text-xs text-warning">
        <UIcon name="i-lucide-hourglass" class="size-3.5 shrink-0" />
        La fuente pidió esperar por su cuota: sigue sola el {{ formatearFechaHora(proceso.esperaCuotaHasta) }}
      </p>
    </div>

    <template #footer>
      <AccionesFuente :proceso="proceso" @accion="(tipo, destino) => emit('accion', tipo, destino)" />
    </template>
  </UCard>
</template>
