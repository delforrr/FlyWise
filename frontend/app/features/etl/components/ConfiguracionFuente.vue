<script setup lang="ts">
import { computed } from "vue";
import { formatearFechaHora } from "~/shared/utils/formato";
import type { ProcesoEtl } from "../types/etl";

/** Cómo y cuándo se carga una fuente, con lo necesario para cambiarlo. */
const props = defineProps<{ proceso: ProcesoEtl }>();
const emit = defineEmits<{ editar: []; alternar: [] }>();

const filas = computed(() => {
  const p = props.proceso;
  const origen = p.operacion
    ? `API de ${p.operacion.proveedor}`
    : p.conexion?.tipoFuente === "archivo" ? "Archivo que subís a mano" : p.conexion?.urlEndpoint;
  return [
    { dato: "Origen", valor: origen ?? "Sin dirección" },
    { dato: "Programación", valor: p.scheduleDescription },
    { dato: "Próxima carga", valor: p.pausado ? "Pausada" : p.proximaEjecucion ? formatearFechaHora(p.proximaEjecucion) : "—" },
    { dato: "Tipo", valor: p.esSistema ? "Incluida en FlyWise" : "Creada por un administrador" },
  ];
});
</script>

<template>
  <section class="space-y-3" aria-labelledby="configuracion-fuente">
    <h2 id="configuracion-fuente" class="text-lg font-semibold">Configuración</h2>
    <dl class="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
      <template v-for="fila in filas" :key="fila.dato">
        <dt class="text-text-muted">{{ fila.dato }}</dt>
        <dd class="break-all">{{ fila.valor }}</dd>
      </template>
    </dl>
    <div class="flex flex-wrap gap-2">
      <UButton color="neutral" variant="outline" icon="i-lucide-pencil" @click="emit('editar')">Editar configuración</UButton>
      <UButton
        color="neutral" variant="ghost"
        :icon="proceso.pausado ? 'i-lucide-play-circle' : 'i-lucide-pause'"
        @click="emit('alternar')">{{ proceso.pausado ? "Reanudar cargas programadas" : "Pausar cargas programadas" }}</UButton>
    </div>
  </section>
</template>
