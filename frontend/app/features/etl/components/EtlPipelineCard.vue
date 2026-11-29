<script setup lang="ts">
import type { ProcesoEtl } from "../types/etl";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";

interface Props {
  proceso: ProcesoEtl;
}

defineProps<Props>();

const emit = defineEmits<{
  "view-discarded": [proceso: ProcesoEtl];
  "view-detail": [proceso: ProcesoEtl];
}>();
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
              {{ proceso.nombre }}
            </h3>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-xs font-medium text-text-muted">
                {{ proceso.nombreConjunto }}
              </span>
              <span
                class="text-3xs font-mono px-1 py-0.2 bg-surface-accent rounded text-text-dim border border-border-subtle/60"
              >
                Stream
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
            {{ proceso.estado === 'running' ? "Total pendiente" : `${proceso.progressPercent}%` }}
          </span>
        </div>
        <UProgress
          :model-value="proceso.estado === 'running' ? null : proceso.progressPercent"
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

    <!-- Botones de Acción Operativa Directa -->
    <template #footer>
      <div class="flex items-center justify-between gap-2 w-full">
        <!-- Acciones secundarias: Ver detalle y auditar descartes -->
        <div class="flex items-center gap-1.5">
          <UButton
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-eye"
            class="text-xs font-medium cursor-pointer transform-gpu transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card"
            title="Ver detalle del proceso"
            aria-label="Ver detalle del proceso"
            @click="emit('view-detail', proceso)"
          >
            Detalle
          </UButton>

          <UButton
            v-if="proceso.filasDescartadas > 0"
            size="xs"
            variant="ghost"
            color="neutral"
            icon="i-lucide-file-text"
            class="text-xs font-medium cursor-pointer transform-gpu transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card"
            @click="emit('view-discarded', proceso)"
          >
            Auditar descartes
          </UButton>
          <span
            v-else
            class="text-2xs text-text-dim flex items-center gap-1 font-mono tabular-nums"
          >
            <UIcon
              name="i-lucide-check"
              class="w-3.5 h-3.5 text-emerald-500 shrink-0"
            />
            Sin errores
          </span>
        </div>

      </div>
    </template>
  </UCard>
</template>
