<script setup lang="ts">
import { useMonitoreoEnVivo } from "~/features/etl/composables/useMonitoreoEnVivo";
import { useMetricasSistema } from "~/features/etl/composables/useMetricasSistema";

/** Colas de trabajo (en vivo por SSE) y métricas del sistema, separadas del monitoreo de ingestas. */
definePageMeta({ layout: "admin" });

useSeoMeta({
  title: "Sistema · FlyWise",
  description: "Colas de trabajo y métricas del sistema.",
});

const enVivo = useMonitoreoEnVivo();
const colas = computed(() => enVivo.instantanea.value?.colas ?? []);
const metricas = useMetricasSistema();

onMounted(() => {
  void metricas.cargar();
  enVivo.iniciar();
});
onUnmounted(() => enVivo.detener());
</script>

<template>
  <div class="space-y-8">
    <header>
      <h1 class="text-xl font-semibold">Estado del sistema</h1>
      <p class="text-sm text-text-muted">Tareas en curso y datos disponibles.</p>
    </header>

    <EtlColasMonitoreo :colas="colas" :en-vivo="enVivo.conectado.value" :error="enVivo.error.value" />

    <div class="space-y-3">
      <div class="flex justify-end">
        <UButton size="xs" color="neutral" variant="outline" icon="i-lucide-refresh-cw" :loading="metricas.cargando.value" @click="metricas.cargar()">
          Actualizar datos
        </UButton>
      </div>
      <EtlMetricasSistema :estadisticas="metricas.estadisticas.value" :cargando="metricas.cargando.value" :error="metricas.error.value" @reintentar="metricas.cargar()" />
    </div>
  </div>
</template>
