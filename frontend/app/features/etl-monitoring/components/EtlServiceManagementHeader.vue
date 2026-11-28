<script setup lang="ts">
interface Props {
  stats: {
    total: number;
    systemCount: number;
    customCount: number;
    activeCount: number;
    errorCount: number;
  };
}

defineProps<Props>();

const emit = defineEmits<{
  (e: "create-service"): void;
  (e: "create-operation"): void;
  (e: "sync-all"): void;
  (e: "pause-all"): void;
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
      <h1 class="text-2xl font-semibold">Servicios de ingesta</h1>
      <div class="flex flex-wrap gap-2">
        <UButton color="neutral" variant="ghost" icon="i-lucide-pause" @click="confirmando = 'pause-all'">Pausar todo</UButton>
        <UButton color="neutral" variant="ghost" icon="i-lucide-play" @click="confirmando = 'sync-all'">Sincronizar todo</UButton>
        <UButton color="neutral" variant="outline" icon="i-lucide-plus" @click="emit('create-service')">Nuevo catálogo CSV</UButton>
        <UButton color="neutral" icon="i-lucide-plus" @click="emit('create-operation')">Nuevo servicio de operaciones</UButton>
      </div>
    </header>
    <p class="text-sm text-text-muted tabular-nums">
      {{ stats.total }} fuentes · {{ stats.systemCount }} del sistema · {{ stats.customCount }} personalizadas · {{ stats.activeCount }} activas · {{ stats.errorCount }} con error
    </p>
    <UModal
      :open="!!confirmando"
      :title="confirmando === 'sync-all' ? 'Sincronizar catálogos' : 'Pausar todos los servicios'"
      :description="confirmando === 'sync-all'
        ? 'Se encolan los catálogos activos en orden: países, aeropuertos, aerolíneas y rutas. Las ejecuciones en curso terminan primero.'
        : 'Se pausa la programación de todos los servicios activos. Las ejecuciones en curso terminan.'"
      @update:open="(abierto) => { if (!abierto) confirmando = null; }"
    >
      <template #footer>
        <UButton variant="ghost" color="neutral" @click="confirmando = null">Cancelar</UButton>
        <UButton color="neutral" @click="confirmar">{{ confirmando === 'sync-all' ? 'Sincronizar todo' : 'Pausar todo' }}</UButton>
      </template>
    </UModal>
  </div>
</template>
