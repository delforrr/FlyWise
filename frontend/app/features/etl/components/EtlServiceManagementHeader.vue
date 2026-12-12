<script setup lang="ts">
import EtlOrdenCarga from "./EtlOrdenCarga.vue";
import type { TargetEntity } from "../types/etl";

interface Props {
  /** Sin datos todavía: no se muestra el resumen para no afirmar «0 fuentes». */
  stats?: {
    total: number;
    systemCount: number;
    customCount: number;
    activeCount: number;
    problemCount: number;
    pausedCount?: number;
  };
  /** Próxima carga programada, ya redactada. */
  proxima?: string;
  /** Pasos del orden de carga sin ningún servicio activo. */
  pausados?: TargetEntity[];
}

defineProps<Props>();

const emit = defineEmits<{
  create: [];
  "sync-all": [];
  "pause-all": [];
  "resume-all": [];
}>();
/** Acciones masivas: cada una pide confirmación antes de emitirse. */
const confirmando = ref<"sync-all" | "pause-all" | null>(null);
function confirmar() {
  if (confirmando.value === "sync-all") emit("sync-all");
  else if (confirmando.value === "pause-all") emit("pause-all");
  confirmando.value = null;
}
</script>

<template>
  <div class="space-y-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-2xl font-semibold">Cargas</h1>
      <div class="flex flex-wrap items-center gap-2">
        <UButton v-if="stats?.pausedCount" color="neutral" variant="ghost" icon="i-lucide-play-circle" @click="emit('resume-all')">Reanudar todo</UButton>
        <UButton color="neutral" variant="ghost" icon="i-lucide-pause" @click="confirmando = 'pause-all'">Pausar todo</UButton>
        <UButton color="neutral" variant="outline" icon="i-lucide-play" @click="confirmando = 'sync-all'">Cargar catálogos</UButton>
        <UButton color="primary" icon="i-lucide-plus" @click="emit('create')">Nueva fuente</UButton>
      </div>
    </header>
    <p v-if="stats" role="status" class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
      <span :class="stats.problemCount ? 'font-semibold text-warning' : 'text-text-main'">
        {{ stats.problemCount ? `${stats.problemCount} ${stats.problemCount === 1 ? "fuente necesita" : "fuentes necesitan"} atención` : "Todo al día" }}
      </span>
      <span class="text-text-muted">{{ stats.total }} fuentes, {{ stats.pausedCount ?? 0 }} pausadas</span>
      <span v-if="proxima" class="text-text-muted">Próxima carga: {{ proxima }}</span>
    </p>
    <UModal
      :open="!!confirmando"
      :title="confirmando === 'sync-all' ? 'Cargar todos los catálogos' : 'Pausar todas las fuentes'"
      :description="confirmando === 'sync-all'
        ? 'Los catálogos activos se cargan uno por uno, en este orden. Lo que ya está en curso termina primero.'
        : 'Se suspenden las cargas programadas. Las que ya están en curso terminan.'"
      @update:open="(abierto) => { if (!abierto) confirmando = null; }"
    >
      <template v-if="confirmando === 'sync-all'" #body>
        <EtlOrdenCarga :pausados="pausados" />
      </template>
      <template #footer>
        <UButton variant="ghost" color="neutral" @click="confirmando = null">Cancelar</UButton>
        <UButton color="neutral" @click="confirmar">{{ confirmando === 'sync-all' ? 'Cargar catálogos' : 'Pausar todo' }}</UButton>
      </template>
    </UModal>
  </div>
</template>
