<script setup lang="ts">
import { describirProgramacion } from "../utils/programacion";
import { ref, computed, watch } from "vue";
import type {
  ProcesoEtl,
  StoredPipeline,
  PipelineConnectionConfig,
  FieldMappingRule,
  TargetEntity,
  IngestionSourceType,
  IngestionDataFormat,
  ProbeEndpointResult,
} from "../types/etl";
import { TARGET_FIELDS_CATALOG } from "../types/etl";
import {
  pipelineIdentitySchema,
  pipelineConnectionSchema,
  pipelineScheduleConfigSchema,
  pipelineSchema,
} from "../schemas/pipelineSchemas";
import EtlEndpointProbeCard from "./EtlEndpointProbeCard.vue";
import EtlSchemaMapper from "./EtlSchemaMapper.vue";
import EtlScheduleFields from "./EtlScheduleFields.vue";
import { usePipelineCrud } from "../composables/usePipelineCrud";
import { columnasDeArchivo } from "../utils/columnasCsv";

interface Props {
  isOpen: boolean;
  pipelineToEdit: ProcesoEtl | null;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "save", data: Partial<ProcesoEtl>): void;
}>();

const { loadPipeline, testEndpoint } = usePipelineCrud();
let editorVersion = 0;
const detailLoading = ref(false);
const detailError = ref("");
const currentStep = ref(1);
const totalSteps = 4;

// Flags de intento de interacción para mostrar errores
const hasAttemptedStep1 = ref(false);
const hasAttemptedStep2 = ref(false);
const hasAttemptedStep3 = ref(false);
const hasAttemptedStep4 = ref(false);

// 1. Datos de Identidad
const nombre = ref("");
const nombreConjunto = ref("");
const descripcion = ref("");
const icon = ref("i-lucide-database");
const entidadDestino = ref<TargetEntity>("aeropuertos");

// 2. Datos de Conexión & Endpoint
const tipoFuente = ref<IngestionSourceType>("http_stream");
const proveedor = ref<'openflights' | 'ourairports' | undefined>();
const urlEndpoint = ref("");
const metodoHttp = ref<"GET">("GET");
const formatoDatos = ref<IngestionDataFormat>("csv");
const separadorCsv = ref<string | undefined>(",");
const csvConCabecera = ref<boolean | undefined>(true);
const headersList = ref<{ key: string; referenciaCredencial: string }[]>([]);
/** Un servicio de archivo no tiene URL ni programación: se ejecuta al subir el archivo desde Servicios. */
const esArchivo = computed(() => tipoFuente.value === "archivo");
// Archivo de ejemplo: solo se lee su primera fila en el navegador para detectar columnas.
const archivoMuestra = ref<File | null>(null);
const errorMuestra = ref("");

// Test Endpoint Probe
const isTesting = ref(false);
const probeResult = ref<ProbeEndpointResult | null>(null);
const detectedColumns = ref<string[]>([]);

// 3. Mapeo Semántico
const mapeoEsquema = ref<FieldMappingRule[]>([]);

// 4. Planificación y RNF-04
const cron = ref("0 4 * * *");
const zona = ref("UTC");
const tamanoLote = ref(2000);
const tiempoLimiteSegundos = ref(300);
const maximoReintentos = ref(2);

// --- REGLAS DE VALIDACIÓN BASADAS EN ESQUEMAS ZOD ---
// Validación Paso 1 (Identidad) mediante Zod
const step1Validation = computed(() => {
  return pipelineIdentitySchema.safeParse({
    nombre: nombre.value,
    nombreConjunto: nombreConjunto.value,
    descripcion: descripcion.value,
    icon: icon.value,
    entidadDestino: entidadDestino.value,
  });
});

const isStep1Valid = computed(() => step1Validation.value.success);

const nameError = computed(() => {
  if (step1Validation.value.success) return "";
  const issue = step1Validation.value.error.issues.find(
    (i) => i.path[0] === "nombre",
  );
  return issue ? issue.message : "";
});

const datasetNameError = computed(() => {
  if (step1Validation.value.success) return "";
  const issue = step1Validation.value.error.issues.find(
    (i) => i.path[0] === "nombreConjunto",
  );
  return issue ? issue.message : "";
});

// Validación Paso 2 (Endpoint & Conexión) mediante Zod
const step2Validation = computed(() => {
  return pipelineConnectionSchema.safeParse(connectionConfig.value);
});

const isStep2Valid = computed(() => step2Validation.value.success);

const endpointUrlError = computed(() => {
  if (step2Validation.value.success) return "";
  const issue = step2Validation.value.error.issues.find(
    (i) => i.path[0] === "urlEndpoint",
  );
  return issue ? issue.message : "";
});

const csvDelimiterError = computed(() => {
  if (step2Validation.value.success) return "";
  const issue = step2Validation.value.error.issues.find(
    (i) => i.path[0] === "separadorCsv",
  );
  return issue ? issue.message : "";
});

// Validación Paso 3 (Mapeo Semántico)
const requiredTargetFields = computed(() => {
  if (proveedor.value === 'ourairports') return [];
  return (TARGET_FIELDS_CATALOG[entidadDestino.value] || []).filter(
    (f) => f.required,
  );
});

const unmappedRequiredFields = computed(() => {
  return requiredTargetFields.value.filter((targetDef) => {
    const rule = mapeoEsquema.value.find(
      (m) => m.campoDestino === targetDef.key,
    );
    return !rule || !rule.columnaOrigen || !rule.columnaOrigen.trim();
  });
});

const isStep3Valid = computed(() => unmappedRequiredFields.value.length === 0);

// Validación Paso 4 (Planificación) mediante Zod
const step4Validation = computed(() => {
  return pipelineScheduleConfigSchema.safeParse({
    cronPreset: cron.value ? "custom" : "manual",
    expresionCron: cron.value,
    scheduleDescription: "Cadencia",
    tamanoLote: tamanoLote.value,

    tiempoLimiteSegundos: tiempoLimiteSegundos.value,
    maximoReintentos: maximoReintentos.value,
  });
});

const isStep4Valid = computed(() => step4Validation.value.success);

const customCronError = computed(() => {
  if (step4Validation.value.success) return "";
  const issue = step4Validation.value.error.issues.find(
    (i) => i.path[0] === "expresionCron",
  );
  return issue ? issue.message : "";
});

const availableIcons = [
  "i-lucide-database",
  "i-lucide-plane-takeoff",
  "i-lucide-radar",
  "i-lucide-route",
  "i-lucide-timer",
  "i-lucide-map-pin",
  "i-lucide-git-commit-horizontal",
  "i-lucide-globe",
  "i-lucide-radio",
  "i-lucide-cpu",
];

const targetEntityOptions = [
  { value: "paises", label: "Países", descripcion: "Nombre y código ISO opcional." },
  { value: "aerolineas", label: "Aerolíneas", descripcion: "Identidad, códigos y estado del catálogo." },
  {
    value: "aeropuertos",
    label: "Catálogo de Aeropuertos y Pistas",
    descripcion: "Coordenadas SRID 4326, pistas y códigos ICAO/IATA.",
  },
  {
    value: "rutas",
    label: "Red de Conexiones y Rutas",
    descripcion: "Pares origen-destino, operadoras y arcos geodésicos.",
  },
  {
    value: "otp_metrics",
    label: "OTP-15 (próxima entrega)",
    disabled: true,
    descripcion: "Vuelos, demoras en minutos, cancelaciones y métricas.",
  },
];

const connectionConfig = computed<PipelineConnectionConfig>(() => esArchivo.value ? {
  tipoFuente: "archivo",
  formatoDatos: formatoDatos.value,
  separadorCsv: separadorCsv.value,
  csvConCabecera: csvConCabecera.value,
} : ({
  proveedor: proveedor.value,
  tipoFuente: tipoFuente.value,
  urlEndpoint: urlEndpoint.value,
  metodoHttp: metodoHttp.value,
  formatoDatos: formatoDatos.value,
  separadorCsv: separadorCsv.value,
  csvConCabecera: csvConCabecera.value,
  headers: headersList.value.filter((h) => h.key.trim() !== ""),
}));

// Reset o precarga al abrir el modal
watch(
  [() => props.isOpen, () => props.pipelineToEdit?.id],
  async ([open, id], _, onCleanup) => {
    editorVersion++;
    isTesting.value = false;
    detailError.value = "";
    detailLoading.value = Boolean(open && id);
    if (open) {
      currentStep.value = 1;
      probeResult.value = null;
      hasAttemptedStep1.value = false;
      hasAttemptedStep2.value = false;
      hasAttemptedStep3.value = false;
      hasAttemptedStep4.value = false;

      if (id) {
        const controller = new AbortController();
        onCleanup(() => controller.abort());
        let detail: StoredPipeline;
        try {
          detail = await loadPipeline(id, controller.signal);
          if (controller.signal.aborted) return;
          if (!detail.conexion || !detail.mapeoEsquema || !detail.configuracionProgramacion || !detail.entidadDestino) {
            throw new Error("La configuración del pipeline está incompleta.");
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            detailError.value = error instanceof Error ? error.message : "No se pudo cargar el pipeline.";
          }
          return;
        } finally {
          if (!controller.signal.aborted) detailLoading.value = false;
        }
        nombre.value = detail.nombre;
        nombreConjunto.value = detail.nombreConjunto;
        descripcion.value = detail.descripcion;
        icon.value = props.pipelineToEdit?.icon ?? "i-lucide-database";
        entidadDestino.value = detail.entidadDestino;

        const { conexion, mapeoEsquema: rules, configuracionProgramacion: schedule } = detail;
        tipoFuente.value = conexion.tipoFuente;
        proveedor.value = conexion.proveedor;
        urlEndpoint.value = conexion.urlEndpoint ?? "https://";
        metodoHttp.value = conexion.metodoHttp ?? "GET";
        formatoDatos.value = conexion.formatoDatos;
        separadorCsv.value = conexion.separadorCsv;
        csvConCabecera.value = conexion.csvConCabecera;
        headersList.value = (conexion.headers ?? []).map(header => ({ ...header }));

        mapeoEsquema.value = [...rules];
        detectedColumns.value = rules.map(rule => rule.columnaOrigen);
        cron.value = schedule.expresionCron;
        zona.value = schedule.zonaHoraria ?? "UTC";
        tamanoLote.value = schedule.tamanoLote;
        tiempoLimiteSegundos.value = schedule.tiempoLimiteSegundos;
        maximoReintentos.value = schedule.maximoReintentos;
      } else {
        nombre.value = "";
        nombreConjunto.value = "";
        descripcion.value = "";
        icon.value = "i-lucide-database";
        entidadDestino.value = "aeropuertos";
        tipoFuente.value = "http_stream";
        urlEndpoint.value = "https://";
        metodoHttp.value = "GET";
        formatoDatos.value = "csv";
        separadorCsv.value = ",";
        csvConCabecera.value = true;
        headersList.value = [];
        mapeoEsquema.value = [];
        proveedor.value = undefined;
        cron.value = "0 4 * * *";
        zona.value = "UTC";
        tamanoLote.value = 2000;
        tiempoLimiteSegundos.value = 300;
        maximoReintentos.value = 2;
        detectedColumns.value = [];
      }
      archivoMuestra.value = null;
      errorMuestra.value = "";
    }
  },
  { immediate: true },
);

// Al pasar a archivo se descartan la programación, el proveedor instalado y la prueba de la URL.
watch(tipoFuente, (tipo) => {
  if (tipo !== "archivo") return;
  cron.value = "";
  proveedor.value = undefined;
  probeResult.value = null;
});

async function detectarDesdeMuestra() {
  const archivo = archivoMuestra.value;
  const version = editorVersion;
  if (!archivo) return;
  try {
    const columnas = await columnasDeArchivo(archivo, separadorCsv.value, csvConCabecera.value);
    if (version !== editorVersion || archivo !== archivoMuestra.value) return;
    errorMuestra.value = columnas.length ? "" : "El archivo no tiene filas para detectar columnas.";
    detectedColumns.value = columnas;
  } catch {
    if (version === editorVersion) errorMuestra.value = "No se pudo leer el archivo de ejemplo.";
  }
}

function elegirMuestra(event: Event) {
  archivoMuestra.value = (event.target as HTMLInputElement).files?.[0] ?? null;
  void detectarDesdeMuestra();
}

watch([separadorCsv, csvConCabecera], () => void detectarDesdeMuestra());

function addHeader() {
  headersList.value.push({ key: "", referenciaCredencial: "" });
}

function removeHeader(idx: number) {
  headersList.value.splice(idx, 1);
}

async function handleTestConnection() {
  const version = editorVersion;
  isTesting.value = true;
  try {
    const result = await testEndpoint(connectionConfig.value);
    if (version !== editorVersion) return;
    probeResult.value = result;
    detectedColumns.value = result.detectedColumns;
  } catch (error) {
    if (version !== editorVersion) return;
    probeResult.value = { success: false, statusCode: 0, latencyMs: 0, contentType: '', sampleRows: [], detectedColumns: [], mensajeError: error instanceof Error ? error.message : 'No se pudo comprobar el recurso' };
  } finally {
    if (version === editorVersion) isTesting.value = false;
  }
}

function handleApplyDetectedColumns(columns: string[]) {
  detectedColumns.value = columns;
  hasAttemptedStep2.value = false;
  // Avanzar al paso de mapeo
  currentStep.value = 3;
}

function goToStep(stepNum: number) {
  if (stepNum > 1 && !isStep1Valid.value) {
    hasAttemptedStep1.value = true;
    currentStep.value = 1;
    return;
  }
  if (stepNum > 2 && !isStep2Valid.value) {
    hasAttemptedStep2.value = true;
    currentStep.value = 2;
    return;
  }
  if (stepNum > 3 && !isStep3Valid.value) {
    hasAttemptedStep3.value = true;
    currentStep.value = 3;
    return;
  }
  currentStep.value = stepNum;
}

function handleNextStep() {
  if (currentStep.value === 1) {
    hasAttemptedStep1.value = true;
    if (!isStep1Valid.value) return;
  } else if (currentStep.value === 2) {
    hasAttemptedStep2.value = true;
    if (!isStep2Valid.value) return;
  } else if (currentStep.value === 3) {
    hasAttemptedStep3.value = true;
    if (!isStep3Valid.value) return;
  }

  if (currentStep.value < totalSteps) {
    currentStep.value++;
  }
}

function handlePrevStep() {
  if (currentStep.value > 1) {
    currentStep.value--;
  }
}

function handleSave() {
  if (detailLoading.value || detailError.value) return;
  hasAttemptedStep1.value = true;
  hasAttemptedStep2.value = true;
  hasAttemptedStep3.value = true;
  hasAttemptedStep4.value = true;

  if (!isStep1Valid.value) {
    currentStep.value = 1;
    return;
  }
  if (!isStep2Valid.value) {
    currentStep.value = 2;
    return;
  }
  if (!isStep3Valid.value) {
    currentStep.value = 3;
    return;
  }
  if (!isStep4Valid.value) {
    currentStep.value = 4;
    return;
  }

  const payload: Partial<ProcesoEtl> = {
    nombre: nombre.value.trim(),
    nombreConjunto: nombreConjunto.value.trim(),
    descripcion: props.pipelineToEdit
      ? descripcion.value
      : descripcion.value.trim() || "Pipeline de ingesta de datos aeronáuticos.",
    icon: icon.value,
    entidadDestino: entidadDestino.value,
    conexion: connectionConfig.value,
    mapeoEsquema: mapeoEsquema.value,
    scheduleDescription: describirProgramacion(cron.value, zona.value),
    configuracionProgramacion: {
      expresionCron: cron.value,
      zonaHoraria: zona.value,
      tamanoLote: tamanoLote.value,
      tiempoLimiteSegundos: tiempoLimiteSegundos.value,
      maximoReintentos: maximoReintentos.value,
    },
  };

  const validation = pipelineSchema.safeParse(payload);
  if (!validation.success) {
    return;
  }

  emit("save", payload);
}
</script>

<template>
  <UModal
    :open="isOpen"
    :title="pipelineToEdit ? `Editar: ${pipelineToEdit.nombre}` : 'Nuevo Servicio de Ingesta ETL'"
    description="Configura la conexión al endpoint, mapeo y parámetros de ejecución asíncrona."
    :ui="{
      content:
        'max-w-3xl bg-surface-card border border-border-subtle rounded-2xl shadow-2xl',
    }"
    @update:open="
      (val: boolean) => {
        if (!val) emit('close');
      }
    "
  >
    <template #body>
      <p v-if="detailLoading" role="status">Cargando configuración del pipeline…</p>
      <p v-else-if="detailError" role="alert">{{ detailError }}</p>
      <div v-else class="space-y-6 text-xs font-feature-tech">
        <!-- Indicador de Pasos (Stepper) -->
        <div class="grid grid-cols-4 gap-2 border-b border-border-subtle pb-4">
          <button
            v-for="step in [
              { num: 1, label: 'Identidad' },
              { num: 2, label: esArchivo ? 'Archivo' : 'Endpoint & Conexión' },
              { num: 3, label: 'Mapeo' },
              { num: 4, label: 'Planificación' },
            ]"
            :key="step.num"
            type="button"
            class="text-left py-1.5 px-2 rounded-lg transition-colors cursor-pointer"
            :class="[
              currentStep === step.num
                ? 'bg-primary/10 border-l-2 border-primary text-primary font-bold'
                : currentStep > step.num
                  ? 'text-text-main font-semibold'
                  : 'text-text-dim hover:text-text-muted',
            ]"
            @click="goToStep(step.num)"
          >
            <span class="block text-[10px] uppercase font-mono">
              Paso {{ step.num }}
            </span>
            <span class="block text-xs truncate">
              {{ step.label }}
            </span>
          </button>
        </div>

        <!-- ============================================== -->
        <!-- PASO 1: Identidad & Destino                     -->
        <!-- ============================================== -->
        <div v-show="currentStep === 1" class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="etl-nombre" class="block font-semibold text-text-main mb-1">
                Nombre del Servicio *
              </label>
              <UInput
                id="etl-nombre"
                v-model="nombre"
                placeholder="Ej. OpenSky Live Vectors"
                size="sm"
                :color="hasAttemptedStep1 && nameError ? 'error' : undefined"
                class="w-full text-xs"
              />
              <p
                v-if="hasAttemptedStep1 && nameError"
                class="text-rose-500 text-[11px] mt-1 flex items-center gap-1 font-sans font-medium"
              >
                <UIcon name="i-lucide-alert-circle" class="w-3.5 h-3.5 shrink-0" />
                {{ nameError }}
              </p>
            </div>
            <div>
              <label for="etl-nombreConjunto" class="block font-semibold text-text-main mb-1">
                Nombre del Dataset *
              </label>
              <UInput
                id="etl-nombreConjunto"
                v-model="nombreConjunto"
                placeholder="Ej. OpenSky Network API"
                size="sm"
                :color="hasAttemptedStep1 && datasetNameError ? 'error' : undefined"
                class="w-full text-xs"
              />
              <p
                v-if="hasAttemptedStep1 && datasetNameError"
                class="text-rose-500 text-[11px] mt-1 flex items-center gap-1 font-sans font-medium"
              >
                <UIcon name="i-lucide-alert-circle" class="w-3.5 h-3.5 shrink-0" />
                {{ datasetNameError }}
              </p>
            </div>
          </div>

          <div>
            <label for="etl-descripcion" class="block font-semibold text-text-main mb-1">
              Descripción Operativa
            </label>
            <UInput
              id="etl-descripcion"
              v-model="descripcion"
              placeholder="Finalidad del dataset, cobertura geográfica y origen de los datos..."
              size="sm"
              class="w-full text-xs"
            />
          </div>

          <!-- Selector de Entidad Destino -->
          <fieldset>
            <legend class="block font-semibold text-text-main mb-1.5">
              Entidad de Destino en FlyWise *
            </legend>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                :aria-pressed="entidadDestino === opt.value"
                v-for="opt in targetEntityOptions"
                :key="opt.value"
                :disabled="opt.value === 'otp_metrics'"
                type="button"
                class="p-3 rounded-xl border text-left transition-all cursor-pointer"
                :class="[
                  entidadDestino === opt.value
                    ? 'border-primary bg-primary/5 text-primary shadow-xs'
                    : 'border-border-subtle bg-surface-card hover:border-border-hover text-text-main',
                ]"
                @click="entidadDestino = opt.value as TargetEntity"
              >
                <span class="font-bold text-xs block mb-1">
                  {{ opt.label }}
                </span>
                <span class="text-[11px] text-text-muted leading-tight block">
                  {{ opt.descripcion }}
                </span>
              </button>
            </div>
          </fieldset>

          <!-- Selector de Icono -->
          <fieldset>
            <legend class="block font-semibold text-text-muted text-[11px] mb-1.5">
              Icono de Identificación
            </legend>
            <div class="flex items-center gap-2 flex-wrap">
              <button
                :aria-pressed="icon === ic"
                :aria-label="ic"
                v-for="ic in availableIcons"
                :key="ic"
                type="button"
                class="w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer"
                :class="[
                  icon === ic
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border-subtle bg-surface-card hover:border-border-hover text-text-dim',
                ]"
                @click="icon = ic"
              >
                <UIcon :name="ic" class="w-4 h-4" />
              </button>
            </div>
          </fieldset>
        </div>

        <!-- ============================================== -->
        <!-- PASO 2: Conexión & Endpoint                     -->
        <!-- ============================================== -->
        <div v-show="currentStep === 2" class="space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label for="etl-tipoFuente" class="block font-semibold text-text-main mb-1">
                Tipo de Conexión *
              </label>
              <select
                id="etl-tipoFuente"
                v-model="tipoFuente"
                class="w-full rounded-md border border-border-subtle bg-surface-accent px-2.5 py-1.5 text-xs text-text-main focus:border-primary focus:outline-none"
              >
                <option value="http_stream">HTTP GET (CSV / .dat)</option>
                <option value="archivo">Archivo (carga manual)</option>
              </select>
            </div>

            <div v-if="!esArchivo">
              <label for="etl-metodoHttp" class="block font-semibold text-text-main mb-1">
                Método HTTP *
              </label>
              <select
                id="etl-metodoHttp"
                v-model="metodoHttp"
                class="w-full rounded-md border border-border-subtle bg-surface-accent px-2.5 py-1.5 text-xs text-text-main focus:border-primary focus:outline-none"
              >
                <option value="GET">GET</option>
              </select>
            </div>

            <div>
              <label for="etl-formatoDatos" class="block font-semibold text-text-main mb-1">
                Formato de Datos *
              </label>
              <select
                id="etl-formatoDatos"
                v-model="formatoDatos"
                class="w-full rounded-md border border-border-subtle bg-surface-accent px-2.5 py-1.5 text-xs text-text-main focus:border-primary focus:outline-none"
              >
                <option value="csv">CSV (Texto separado por coma)</option>
              </select>
            </div>
          </div>

          <!-- Archivo de ejemplo (carga manual) -->
          <div v-if="esArchivo" class="space-y-1">
            <label for="etl-archivoMuestra" class="block font-semibold text-text-main mb-1">
              Archivo de ejemplo
            </label>
            <input
              id="etl-archivoMuestra"
              type="file"
              accept=".csv,.dat,.txt,.tsv"
              class="block w-full text-xs text-text-main file:mr-3 file:rounded-md file:border file:border-border-subtle file:bg-surface-accent file:px-2.5 file:py-1.5 file:text-xs file:text-text-main"
              @change="elegirMuestra"
            >
            <p v-if="errorMuestra" role="alert" class="text-rose-500 text-[11px] font-medium">{{ errorMuestra }}</p>
            <p v-else-if="archivoMuestra && detectedColumns.length" role="status" class="text-[11px] text-text-muted">
              {{ detectedColumns.length }} columnas detectadas: {{ detectedColumns.join(", ") }}
            </p>
            <p v-else class="text-[10px] text-text-dim">
              Opcional. Se lee solo la primera fila en el navegador para proponer columnas en el mapeo.
              El archivo a importar se sube desde Servicios, con el botón de ejecutar del servicio.
            </p>
          </div>

          <!-- URL del Endpoint -->
          <div v-else>
            <label for="etl-urlEndpoint" class="block font-semibold text-text-main mb-1">
              URL del Endpoint / Recurso Remoto *
            </label>
            <UInput
              id="etl-urlEndpoint"
              v-model="urlEndpoint"
              placeholder="https://api.aviation-feed.com/v1/delays.csv"
              size="sm"
              icon="i-lucide-link"
              :color="hasAttemptedStep2 && endpointUrlError ? 'error' : undefined"
              class="w-full font-mono text-xs"
            />
            <p
              v-if="hasAttemptedStep2 && endpointUrlError"
              class="text-rose-500 text-[11px] mt-1 flex items-center gap-1 font-sans font-medium"
            >
              <UIcon name="i-lucide-alert-circle" class="w-3.5 h-3.5 shrink-0" />
              {{ endpointUrlError }}
            </p>
            <span v-else class="text-[10px] text-text-dim mt-1 block">
              URL fija de un host autorizado por el administrador del servidor.
            </span>
          </div>

          <!-- Opciones de CSV / JSON -->
          <div
            v-if="formatoDatos === 'csv'"
            class="grid grid-cols-2 gap-3 p-3 rounded-xl border border-border-subtle bg-surface-card"
          >
            <div>
              <label for="etl-separadorCsv" class="block text-[11px] font-semibold text-text-muted mb-1">
                Delimitador CSV: *
              </label>
              <UInput
                id="etl-separadorCsv"
                v-model="separadorCsv"
                size="xs"
                :color="hasAttemptedStep2 && csvDelimiterError ? 'error' : undefined"
                class="w-24 font-mono text-center text-xs"
              />
              <p
                v-if="hasAttemptedStep2 && csvDelimiterError"
                class="text-rose-500 text-[10px] mt-1 font-medium"
              >
                {{ csvDelimiterError }}
              </p>
            </div>
            <div class="flex items-center pt-4">
              <UCheckbox
                v-model="csvConCabecera"
                label="Primera fila contiene encabezados"
              />
            </div>
          </div>

          <!-- Cabeceras HTTP de Autenticación -->
          <div v-if="!esArchivo" class="space-y-2 pt-2 border-t border-border-subtle">
            <div class="flex items-center justify-between">
              <span class="font-semibold text-xs text-text-main">
                Cabeceras HTTP Personalizadas (Tokens / API Keys)
              </span>
              <UButton
                size="xs"
                variant="ghost"
                color="primary"
                icon="i-lucide-plus"
                class="cursor-pointer text-[11px] font-bold"
                @click="addHeader"
              >
                Añadir Cabecera
              </UButton>
            </div>

            <div
              v-for="(hdr, idx) in headersList"
              :key="idx"
              class="flex items-center gap-2"
            >
              <UInput
                v-model="hdr.key"
                placeholder="Header (ej. x-api-key)"
                size="xs"
                class="w-1/3 font-mono text-xs"
              />
              <UInput
                v-model="hdr.referenciaCredencial"
                placeholder="Variable autorizada del servidor"
                type="text"
                size="xs"
                class="flex-1 font-mono text-xs"
              />
              <UButton
                size="xs"
                variant="ghost"
                color="error"
                icon="i-lucide-trash"
                class="cursor-pointer shrink-0"
                @click="removeHeader(idx)"
              />
            </div>
          </div>

          <!-- Widget de Verificación Activa (Probe & Ping) -->
          <EtlEndpointProbeCard
            v-if="!esArchivo"
            :conexion="connectionConfig"
            :probe-result="probeResult"
            :is-loading="isTesting"
            @test-conexion="handleTestConnection"
            @apply-detected-columns="handleApplyDetectedColumns"
          />
        </div>

        <!-- ============================================== -->
        <!-- PASO 3: Mapeo Semántico                         -->
        <!-- ============================================== -->
        <div v-show="currentStep === 3" class="space-y-4">
          <p v-if="proveedor === 'ourairports'" class="text-sm text-text-muted">OurAirports utiliza las columnas de su formato oficial. No requiere correspondencias manuales de campos.</p>
          <!-- Alerta de validación de mapeo requerido -->
          <div
            v-if="hasAttemptedStep3 && !isStep3Valid"
            class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5"
          >
            <UIcon name="i-lucide-alert-triangle" class="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <div class="space-y-1">
              <span class="font-bold block text-text-main">
                Faltan campos obligatorios por mapear
              </span>
              <p class="text-[11px] leading-relaxed text-text-muted">
                Debes mapear una columna de origen para cada uno de los campos requeridos:
                <strong class="text-rose-600 dark:text-rose-400 font-semibold">
                  {{ unmappedRequiredFields.map((f) => f.label).join(", ") }}
                </strong>.
              </p>
            </div>
          </div>

          <EtlSchemaMapper
            v-if="proveedor !== 'ourairports'"
            v-model="mapeoEsquema"
            :entidad-destino="entidadDestino"
            :detected-columns="detectedColumns"
          />
        </div>

        <!-- ============================================== -->
        <!-- PASO 4: Planificación & Guardrails RNF-04       -->
        <!-- ============================================== -->
        <div v-show="currentStep === 4" class="space-y-4">
          <EtlScheduleFields v-if="currentStep === 4 && !detailLoading && !esArchivo"
            v-model:cron="cron" v-model:zona="zona" />
          <p v-else-if="esArchivo" class="text-sm text-text-muted">
            Sin programación: el servicio se ejecuta cada vez que subís un archivo desde Servicios.
          </p>
          <p v-if="hasAttemptedStep4 && customCronError" class="text-sm text-error">{{ customCronError }}</p>
          <p v-if="!pipelineToEdit" class="text-sm text-muted">El servicio se crea pausado.</p>

          <!-- Guardrail RNF-04: Batch Size en BullMQ -->
          <div class="p-3.5 rounded-xl border border-border-subtle bg-surface-card space-y-2">
            <div class="flex items-center justify-between">
              <div>
                <span class="font-bold text-xs text-text-main block">
                  Tamaño de Lote por Worker (Guardrail RNF-04)
                </span>
                <span class="text-[11px] text-text-muted">
                  Restricción de arquitectura: Entre 1.000 y 5.000 filas por chunk en BullMQ.
                </span>
              </div>
              <UBadge color="primary" variant="subtle" size="sm" class="font-mono font-bold">
                {{ tamanoLote.toLocaleString() }} filas
              </UBadge>
            </div>

            <UFieldGroup class="w-full flex">
              <UButton
                v-for="s in [1000, 2000, 5000]"
                :key="s"
                :variant="tamanoLote === s ? 'solid' : 'outline'"
                :color="tamanoLote === s ? 'primary' : 'neutral'"
                size="xs"
                class="flex-1 justify-center font-mono cursor-pointer"
                @click="tamanoLote = s"
              >
                {{ s.toLocaleString() }} filas
              </UButton>
            </UFieldGroup>
          </div>

          <!-- Concurrencia y Resiliencia -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="etl-maximoReintentos" class="block text-[11px] font-semibold text-text-muted mb-1">
                Reintentos ante Fallo:
              </label>
              <select
                id="etl-maximoReintentos"
                v-model.number="maximoReintentos"
                class="w-full rounded-md border border-border-subtle bg-surface-accent px-2.5 py-1.5 text-xs text-text-main focus:border-primary focus:outline-none"
              >
                <option v-if="![1, 2, 5].includes(maximoReintentos)" :value="maximoReintentos">
                  {{ maximoReintentos }} reintentos
                </option>
                <option :value="1">1 reintento</option>
                <option :value="2">2 reintentos (Backoff exponencial)</option>
                <option :value="5">5 reintentos</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="w-full flex items-center justify-between">
        <UButton
          variant="outline"
          color="neutral"
          size="sm"
          class="text-xs font-semibold cursor-pointer"
          @click="emit('close')"
        >
          Cancelar
        </UButton>

        <div v-if="!detailLoading && !detailError" class="flex items-center gap-2">
          <UButton
            v-if="currentStep > 1"
            variant="outline"
            color="neutral"
            size="sm"
            icon="i-lucide-arrow-left"
            class="text-xs font-semibold cursor-pointer"
            @click="handlePrevStep"
          >
            Anterior
          </UButton>

          <UButton
            v-if="currentStep < totalSteps"
            color="primary"
            size="sm"
            trailing-icon="i-lucide-arrow-right"
            class="text-xs font-semibold cursor-pointer text-white"
            @click="handleNextStep"
          >
            Siguiente Paso
          </UButton>

          <UButton
            v-else
            color="success"
            size="sm"
            icon="i-lucide-check-circle"
            class="text-xs font-semibold cursor-pointer text-white"
            @click="handleSave"
          >
            {{ pipelineToEdit ? "Guardar Cambios" : "Crear Servicio" }}
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
