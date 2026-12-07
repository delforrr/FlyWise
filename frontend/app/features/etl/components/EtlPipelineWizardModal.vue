<script setup lang="ts">
import { computed } from "vue";
import { usePipelineWizard } from "../composables/usePipelineWizard";
import type { ProcesoEtl } from "../types/etl";
import WizardPasoConexion from "./wizard/WizardPasoConexion.vue";
import WizardPasoIdentidad from "./wizard/WizardPasoIdentidad.vue";
import WizardPasoMapeo from "./wizard/WizardPasoMapeo.vue";
import WizardPasoProgramacion from "./wizard/WizardPasoProgramacion.vue";
import WizardModal from "./wizard/WizardModal.vue";

const props = defineProps<{ isOpen: boolean; pipelineToEdit: ProcesoEtl | null }>();
const emit = defineEmits<{ close: []; save: [data: Partial<ProcesoEtl>] }>();

const {
  form, pasoActual, esArchivo, conexion, errores, camposSinMapear, cargandoDetalle, errorDetalle,
  probando, resultadoPrueba, columnasDetectadas, archivoMuestra, errorMuestra,
  elegirMuestra, probarConexion, aplicarColumnas, irAPaso, siguiente, anterior, servicioParaGuardar,
} = usePipelineWizard(() => props.isOpen, () => props.pipelineToEdit);

const pasos = computed(() => [
  { num: 1, label: "Identidad" },
  { num: 2, label: esArchivo.value ? "Archivo" : "Endpoint & Conexión" },
  { num: 3, label: "Mapeo" },
  { num: 4, label: "Planificación" },
]);

function guardar() {
  const servicio = servicioParaGuardar();
  if (servicio) emit("save", servicio);
}
</script>

<template>
  <WizardModal
    :open="isOpen"
    :title="pipelineToEdit ? `Editar: ${pipelineToEdit.nombre}` : 'Nuevo Servicio de Ingesta ETL'"
    description="Configura la conexión al endpoint, mapeo y parámetros de ejecución asíncrona."
    :pasos="pasos"
    :paso-actual="pasoActual"
    :cargando="cargandoDetalle"
    texto-cargando="Cargando configuración del pipeline…"
    :error-carga="errorDetalle"
    :texto-guardar="pipelineToEdit ? 'Guardar Cambios' : 'Crear Servicio'"
    @close="emit('close')"
    @ir="irAPaso"
    @anterior="anterior"
    @siguiente="siguiente"
    @guardar="guardar"
  >
    <WizardPasoIdentidad v-show="pasoActual === 1" v-model:form="form" :errores="errores" />
    <WizardPasoConexion
      v-show="pasoActual === 2"
      v-model:form="form"
      :es-archivo="esArchivo"
      :conexion="conexion"
      :errores="errores"
      :resultado-prueba="resultadoPrueba"
      :probando="probando"
      :archivo-muestra="archivoMuestra"
      :error-muestra="errorMuestra"
      :columnas-detectadas="columnasDetectadas"
      @elegir-muestra="elegirMuestra"
      @probar="probarConexion"
      @aplicar-columnas="aplicarColumnas"
    />
    <WizardPasoMapeo
      v-show="pasoActual === 3"
      v-model:form="form"
      :columnas-detectadas="columnasDetectadas"
      :faltantes="camposSinMapear.map((campo) => campo.label)"
      :mostrar-faltantes="errores.mapeo"
    />
    <WizardPasoProgramacion
      v-show="pasoActual === 4"
      v-model:form="form"
      :es-archivo="esArchivo"
      :mostrar-programacion="pasoActual === 4 && !cargandoDetalle"
      :error-cron="errores.cron"
      :creando="!pipelineToEdit"
    />
  </WizardModal>
</template>
