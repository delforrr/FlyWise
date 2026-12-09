<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import type { ColaMonitoreo } from "../types/monitoreo";
import { nombreCola } from "../utils/colas";

defineProps<{ colas: ColaMonitoreo[]; enVivo: boolean; error: string | null }>();

const ESTADOS = [
  { clave: "waiting", etiqueta: "En espera", color: "neutral" },
  { clave: "active", etiqueta: "Activos", color: "info" },
  { clave: "completed", etiqueta: "Completados", color: "success" },
  { clave: "failed", etiqueta: "Fallidos", color: "error" },
] as const;
</script>

<template>
  <section class="space-y-4" aria-labelledby="colas-titulo">
    <header class="flex flex-wrap items-center gap-3">
      <h2 id="colas-titulo" class="text-lg font-semibold">Tareas en segundo plano</h2>
      <UBadge :color="enVivo ? 'success' : 'neutral'" variant="subtle" size="sm" :label="enVivo ? 'En vivo' : 'Sin conexión'" />
    </header>
    <p v-if="error" role="status" class="text-sm text-text-muted">{{ error }}</p>
    <UEmpty v-if="!colas.length" variant="naked" icon="i-lucide-list-checks" title="Todavía no hay datos de las tareas." />
    <ul v-else class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <li v-for="cola in colas" :key="cola.nombre">
        <UCard variant="subtle" class="h-full" :ui="{ body: 'p-4 sm:p-4' }">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-medium">{{ nombreCola(cola.nombre) }}</h3>
            <UBadge v-if="cola.pausada" color="warning" variant="subtle" size="sm" label="Pausada" />
          </div>
          <dl class="mt-3 grid grid-cols-4 gap-2 text-center">
            <div v-for="estado in ESTADOS" :key="estado.clave">
              <dt class="text-2xs text-text-muted">{{ estado.etiqueta }}</dt>
              <dd class="mt-1">
                <UBadge :color="estado.color" variant="subtle" class="tabular-nums" :label="formatearCantidad(cola.trabajos[estado.clave])" />
                <ULink v-if="estado.clave === 'failed' && cola.trabajos.failed" to="/admin?estado=problemas" class="mt-1 block text-xs underline underline-offset-4">Ver</ULink>
              </dd>
            </div>
          </dl>
          <UProgress
            v-if="cola.trabajos.active || cola.trabajos.waiting"
            class="mt-3"
            size="xs"
            :model-value="null"
            :aria-label="`${nombreCola(cola.nombre)} procesando`"
          />
        </UCard>
      </li>
    </ul>
  </section>
</template>
