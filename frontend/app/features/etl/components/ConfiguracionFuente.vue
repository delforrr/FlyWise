<script setup lang="ts">
import { computed } from "vue";
import ResumenConfiguracion from "~/shared/components/fuente/ResumenConfiguracion.vue";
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
  <ResumenConfiguracion :filas="filas" :pausado="!!proceso.pausado" @editar="emit('editar')" @alternar="emit('alternar')" />
</template>
