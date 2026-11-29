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
  create: [];
  "sync-all": [];
  "pause-all": [];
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
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
        <!-- Alta: secundaria, a la izquierda -->
        <UButton color="neutral" variant="ghost" size="sm" icon="i-lucide-plus" @click="emit('create')">Nuevo servicio</UButton>
        <USeparator orientation="vertical" class="hidden h-6 sm:block" />
        <!-- Acciones masivas: lo principal de la pantalla; sincronizar con el color primario -->
        <div class="flex gap-2">
          <UButton color="neutral" variant="soft" size="md" icon="i-lucide-pause" @click="confirmando = 'pause-all'">Pausar todo</UButton>
          <UButton color="primary" size="md" icon="i-lucide-play" @click="confirmando = 'sync-all'">Sincronizar todo</UButton>
        </div>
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
