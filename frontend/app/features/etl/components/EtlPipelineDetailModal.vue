<script setup lang="ts">
import { computed } from "vue";
import type { ProcesoEtl } from "../types/etl";
import { estadoDeEjecucion, type EstadoVisible } from "../utils/estadoEtl";
import { formatearFechaHora, formatearCantidad, formatearPorcentaje } from "~/shared/utils/formato";
import { resumenFilas } from "../utils/resumenFilas";
import EtlEstadoBadge from "./EtlEstadoBadge.vue";

interface Props {
  isOpen: boolean;
  proceso: ProcesoEtl | null;
}

const props = defineProps<Props>();
const estado = computed(() => props.proceso?.estado === 'advertencia' ? 'advertencia' : props.proceso?.estadoEjecucion ?? props.proceso?.estado);
const enCurso = computed(() => estado.value === 'pending' || estado.value === 'running');
/** BTS y OAG muestran su avance en Indicadores; el resto, en Monitoreo. */
const enlaceProgreso = computed(() => {
  const fuente = props.proceso?.proveedor?.toLowerCase();
  return fuente === 'oag' || fuente === 'bts' ? `/admin/indicadores?fuente=${fuente}` : '/admin#actividad-reciente';
});
const estadoBadge = computed(() => estadoDeEjecucion(estado.value ?? 'idle'));
// El detalle habla de la última ejecución: una terminada se informa como completada o fallida.
const etiquetaBadge = computed(() => ({ success: 'Completada', error: 'Fallida' } as Partial<Record<EstadoVisible, string>>)[estadoBadge.value]);

const emit = defineEmits<{
  close: [];
  "view-discarded": [proceso: ProcesoEtl];
}>();

// Formateo del tiempo estimado de ejecución según filas y velocidad
const executionTimeFormatted = computed<string | null>(() => {
  if (
    !props.proceso?.averageSpeedRowsPerSec ||
    props.proceso.averageSpeedRowsPerSec <= 0
  ) {
    return null;
  }
  const totalSeconds = Math.round(
    props.proceso.filasProcesadas / props.proceso.averageSpeedRowsPerSec,
  );
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}m ${secs}s`;
});

// Tasa porcentual de registros descartados
const errorRateFormatted = computed<string>(() => {
  const processed = props.proceso?.filasProcesadas ?? 0;
  const discarded = props.proceso?.filasDescartadas ?? 0;
  const attempted = processed + discarded;
  return formatearPorcentaje(attempted ? 100 * discarded / attempted : 0);
});
</script>

<template>
  <UModal
    :open="isOpen && !!proceso"
    :title="`Detalle — ${proceso?.nombre ?? ''}`"
    description="Resultado de la última carga y cuándo es la próxima."
    :ui="{
      content:
        'sm:max-w-xl bg-surface-card border border-border-subtle rounded-2xl shadow-2xl',
    }"
    @update:open="
      (val: boolean) => {
        if (!val) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="proceso" class="space-y-4 font-feature-tech text-xs">
        <!-- 1. Cabecera Informativa de la Fuente -->
        <div
          class="p-3.5 rounded-xl bg-surface-accent/70 border border-border-subtle flex items-start justify-between gap-3"
        >
          <div class="flex items-start gap-3 min-w-0">
            <div
              class="w-10 h-10 rounded-lg bg-surface-accent border border-border-subtle flex items-center justify-center text-primary shrink-0"
            >
              <UIcon :name="proceso.icon" class="w-5 h-5" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-bold text-text-main text-sm truncate">
                  {{ proceso.nombre }}
                </span>
              </div>
              <span
                class="text-2xs font-mono text-text-muted block truncate"
              >
                {{ proceso.proveedor }}
              </span>
              <p
                class="text-2xs text-text-dim mt-1 line-clamp-2 leading-relaxed"
              >
                {{ proceso.descripcion }}
              </p>
            </div>
          </div>

          <!-- Estado actual del proceso -->
          <div class="shrink-0" role="status">
            <EtlEstadoBadge :estado="estadoBadge" :etiqueta="etiquetaBadge" />
          </div>
        </div>

        <!-- 2. Progreso técnico activo si está corriendo o pausado -->
        <div
          v-if="enCurso"
          class="p-3 rounded-xl border border-border-subtle bg-surface-card space-y-1.5"
        >
          <div class="flex items-center justify-between text-2xs font-mono">
            <span class="text-text-muted">Progreso de importación</span>
            <span class="font-bold text-text-main tabular-nums">
              Total pendiente
            </span>
          </div>
          <UProgress
            :model-value="null"
            size="xs"
            color="primary"
            class="h-1.5 rounded-full"
          />
          <p
            v-if="proceso.currentStepMessage"
            class="text-2xs text-text-dim font-mono truncate pt-0.5"
          >
            {{ proceso.currentStepMessage }}
          </p>
        </div>
        <p v-if="(estado === 'failed' || estado === 'error') && proceso.currentStepMessage" role="alert" class="text-error">
          {{ proceso.currentStepMessage }}
        </p>

        <!-- 3. Métricas de Filas (Procesadas vs Descartadas) -->
        <div class="space-y-1.5">
          <span
            class="text-2xs font-semibold text-text-muted uppercase tracking-wider block"
          >
            Resultado
          </span>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <!-- Filas Procesadas -->
            <div
              class="p-3.5 rounded-xl border border-border-subtle bg-surface-card space-y-2 shadow-xs"
            >
              <div class="flex items-center justify-between">
                <span class="text-text-muted text-2xs"
                  >Filas cargadas</span
                >
                <UIcon name="i-lucide-database" class="w-4 h-4 text-primary" />
              </div>
              <div>
                <span
                  class="font-mono text-lg font-bold text-text-main tabular-nums block leading-none"
                >
                  {{ formatearCantidad(proceso.filasProcesadas) }}
                </span>
                <span v-if="!enCurso" class="text-3xs text-text-dim font-mono block mt-1">
                  de {{ formatearCantidad(proceso.totalEstimatedRows) }} leídas
                </span>
              </div>
            </div>

            <!-- Filas Descartadas -->
            <div
              class="p-3.5 rounded-xl border border-border-subtle bg-surface-card space-y-2 shadow-xs"
            >
              <div class="flex items-center justify-between">
                <span class="text-text-muted text-2xs"
                  >Filas descartadas</span
                >
                <UIcon
                  v-if="!enCurso || proceso.filasDescartadas > 0"
                  :name="
                    proceso.filasDescartadas > 0
                      ? 'i-lucide-alert-circle'
                      : 'i-lucide-check-circle'
                  "
                  class="w-4 h-4"
                  :class="
                    proceso.filasDescartadas > 0
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  "
                />
              </div>
              <div>
                <div class="flex items-baseline gap-2">
                  <span
                    class="font-mono text-lg font-bold tabular-nums leading-none"
                    :class="
                      proceso.filasDescartadas > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-text-main'
                    "
                  >
                    {{ formatearCantidad(proceso.filasDescartadas) }}
                  </span>
                  <span class="text-3xs font-mono text-text-dim">
                    ({{ errorRateFormatted }})
                  </span>
                </div>
                <span v-if="proceso.filasExcluidas" class="mt-1 block text-2xs text-text-muted">
                  {{ resumenFilas(proceso.filasProcesadas, proceso.filasDescartadas, proceso.filasExcluidas) }}
                </span>
                <span
                  v-if="!enCurso || proceso.filasDescartadas > 0"
                  class="text-3xs font-mono block mt-1"
                  :class="
                    proceso.filasDescartadas > 0
                      ? 'text-amber-600/80 dark:text-amber-400/80'
                      : 'text-emerald-600 dark:text-emerald-400'
                  "
                >
                  {{
                    proceso.filasDescartadas > 0
                      ? "No se cargaron"
                      : "Sin descartes registrados"
                  }}
                </span>
              </div>

              <!-- Enlace directo para auditar si hay descartes -->
              <div
                class="pt-2 border-t border-border-subtle/60 flex items-center justify-between text-3xs font-mono"
              >
                <span class="text-text-muted">{{ enCurso ? "En proceso" : "Motivos:" }}</span>
                <UButton
                  v-if="enCurso"
                  :to="enlaceProgreso"
                  icon="i-lucide-activity"
                  variant="outline"
                  color="info"
                  size="xs"
                  class="text-3xs font-bold"
                >
                  Ver progreso
                </UButton>
                <UButton
                  v-else-if="proceso.filasDescartadas > 0"
                  icon="i-lucide-file-text"
                  variant="outline"
                  color="warning"
                  size="xs"
                  class="text-3xs font-bold cursor-pointer"
                  @click="emit('view-discarded', proceso)"
                >
                  Ver descartes
                </UButton>
                <span v-else class="text-emerald-500 font-semibold"
                  >Todo en orden</span
                >
              </div>
            </div>
          </div>
        </div>

        <!-- 4. Cronograma de Sincronización -->
        <div class="space-y-1.5">
          <span
            class="text-2xs font-semibold text-text-muted uppercase tracking-wider block"
          >
            Programación
          </span>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <!-- Última Sincronización -->
            <div
              class="p-3 rounded-xl border border-border-subtle bg-surface-card space-y-1 shadow-xs"
            >
              <div
                class="flex items-center gap-1.5 text-text-muted text-2xs"
              >
                <UIcon name="i-lucide-history" class="w-3.5 h-3.5" />
                <span>Última carga</span>
              </div>
              <span
                class="font-mono text-xs font-semibold text-text-main block tabular-nums"
              >
                {{ proceso.lastSyncAt ? formatearFechaHora(proceso.lastSyncAt) : "Todavía no se cargó" }}
              </span>
              <span class="text-3xs font-mono text-text-dim block">
                {{
                  executionTimeFormatted
                    ? `Duró unos ${executionTimeFormatted}`
                    : ""
                }}
              </span>
            </div>

            <!-- Próxima Programada -->
            <div
              class="p-3 rounded-xl border border-border-subtle bg-surface-card space-y-1 shadow-xs"
            >
              <div
                class="flex items-center gap-1.5 text-text-muted text-2xs"
              >
                <UIcon
                  name="i-lucide-calendar-clock"
                  class="w-3.5 h-3.5 text-primary"
                />
                <span>Próxima carga</span>
              </div>
              <span
                class="font-mono text-xs font-semibold text-text-main block tabular-nums"
              >
                {{ proceso.nextScheduledSync }}
              </span>
              <span
                class="text-3xs font-mono text-text-dim block truncate"
                :title="proceso.scheduleDescription"
              >
                {{ proceso.scheduleDescription }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div
        class="w-full flex items-center justify-between gap-3 font-mono text-xs"
      >
        <div class="flex items-center gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            class="text-xs cursor-pointer"
            @click="emit('close')"
          >
            Cerrar
          </UButton>

          <!-- Monitoreo es de lectura: las acciones viven en Servicios. -->
          <UButton
            to="/admin/servicios"
            variant="link"
            color="neutral"
            size="sm"
            icon="i-lucide-settings"
            class="text-xs"
          >
            Gestionar fuentes
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
