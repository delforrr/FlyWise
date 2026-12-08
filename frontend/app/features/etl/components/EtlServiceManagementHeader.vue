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
      <h1 class="text-2xl font-semibold">Fuentes de datos</h1>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <!-- Alta: secundaria, a la izquierda -->
        <UButton color="neutral" variant="outline" size="sm" icon="i-lucide-plus" @click="emit('create')">Nueva fuente</UButton>
        <USeparator orientation="vertical" class="hidden h-6 sm:block" />
        <!-- Acciones masivas: lo principal de la pantalla; sincronizar con el color primario -->
        <div class="flex gap-2">
          <UButton v-if="stats?.pausedCount" color="neutral" variant="soft" size="md" icon="i-lucide-play-circle" @click="emit('resume-all')">Reanudar todo</UButton>
          <UButton color="neutral" variant="soft" size="md" icon="i-lucide-pause" @click="confirmando = 'pause-all'">Pausar todo</UButton>
          <UButton color="primary" size="md" icon="i-lucide-play" @click="confirmando = 'sync-all'">Cargar todo</UButton>
        </div>
      </div>
    </header>
    <p v-if="stats" class="text-sm text-text-muted tabular-nums">
      {{ stats.total }} fuentes · {{ stats.activeCount }} activas · {{ stats.pausedCount ?? 0 }} pausadas · {{ stats.problemCount }} con problemas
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
        <UButton color="neutral" @click="confirmar">{{ confirmando === 'sync-all' ? 'Cargar todo' : 'Pausar todo' }}</UButton>
      </template>
    </UModal>
  </div>
</template>
