<script setup lang="ts">
import type { PipelineConnectionConfig, ProbeEndpointResult } from "../../types/etl";
import type { FormularioPipeline } from "../../utils/pipelineWizard";
import EtlEndpointProbeCard from "../EtlEndpointProbeCard.vue";
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";

const form = defineModel<FormularioPipeline>("form", { required: true });
defineProps<{
  esArchivo: boolean;
  conexion: PipelineConnectionConfig;
  errores: { urlEndpoint: string; separadorCsv: string };
  resultadoPrueba: ProbeEndpointResult | null;
  probando: boolean;
  archivoMuestra: File | null;
  errorMuestra: string;
  columnasDetectadas: string[];
}>();
const emit = defineEmits<{ "elegir-muestra": [archivo: File | null]; probar: []; "aplicar-columnas": [columnas: string[]] }>();

const SELECT = "w-full rounded-md border border-border-subtle bg-surface-accent px-2.5 py-1.5 text-xs text-text-main focus:border-primary focus:outline-none";
const elegir = (evento: Event) => emit("elegir-muestra", (evento.target as HTMLInputElement).files?.[0] ?? null);
</script>

<template>
  <div class="space-y-4">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div>
        <label for="etl-tipoFuente" class="mb-1 block font-semibold text-text-main">Tipo de Conexión *</label>
        <select id="etl-tipoFuente" v-model="form.tipoFuente" :class="SELECT">
          <option value="http_stream">HTTP GET (CSV / .dat)</option>
          <option value="archivo">Archivo (carga manual)</option>
        </select>
      </div>
      <div v-if="!esArchivo">
        <label for="etl-metodoHttp" class="mb-1 block font-semibold text-text-main">Método HTTP *</label>
        <select id="etl-metodoHttp" v-model="form.metodoHttp" :class="SELECT">
          <option value="GET">GET</option>
        </select>
      </div>
      <div>
        <label for="etl-formatoDatos" class="mb-1 block font-semibold text-text-main">Formato de Datos *</label>
        <select id="etl-formatoDatos" v-model="form.formatoDatos" :class="SELECT">
          <option value="csv">CSV (Texto separado por coma)</option>
        </select>
      </div>
    </div>

    <div v-if="esArchivo" class="space-y-1">
      <label for="etl-archivoMuestra" class="mb-1 block font-semibold text-text-main">Archivo de ejemplo</label>
      <input
        id="etl-archivoMuestra"
        type="file"
        accept=".csv,.dat,.txt,.tsv"
        class="block w-full text-xs text-text-main file:mr-3 file:rounded-md file:border file:border-border-subtle file:bg-surface-accent file:px-2.5 file:py-1.5 file:text-xs file:text-text-main"
        @change="elegir"
      >
      <p v-if="errorMuestra" role="alert" class="text-2xs font-medium text-rose-500">{{ errorMuestra }}</p>
      <p v-else-if="archivoMuestra && columnasDetectadas.length" role="status" class="text-2xs text-text-muted">
        {{ columnasDetectadas.length }} columnas detectadas: {{ columnasDetectadas.join(", ") }}
      </p>
      <p v-else class="text-3xs text-text-dim">
        Opcional. Se lee solo la primera fila en el navegador para proponer columnas en el paso siguiente.
        El archivo a importar se sube desde Servicios, con el botón de ejecutar del servicio.
      </p>
    </div>
    <div v-else>
      <label for="etl-urlEndpoint" class="mb-1 block font-semibold text-text-main">Dirección web del archivo *</label>
      <UInput
        id="etl-urlEndpoint"
        v-model="form.urlEndpoint"
        placeholder="https://api.aviation-feed.com/v1/delays.csv"
        size="sm"
        icon="i-lucide-link"
        :color="errores.urlEndpoint ? 'error' : undefined"
        class="w-full font-mono text-xs"
      />
      <WizardCampoError :mensaje="errores.urlEndpoint" />
      <span v-if="!errores.urlEndpoint" class="mt-1 block text-3xs text-text-dim">
        URL fija de un host autorizado por el administrador del servidor.
      </span>
    </div>

    <div v-if="form.formatoDatos === 'csv'" class="grid grid-cols-2 gap-3 rounded-xl border border-border-subtle bg-surface-card p-3">
      <div>
        <label for="etl-separadorCsv" class="mb-1 block text-2xs font-semibold text-text-muted">Delimitador CSV: *</label>
        <UInput
          id="etl-separadorCsv"
          v-model="form.separadorCsv"
          size="xs"
          :color="errores.separadorCsv ? 'error' : undefined"
          class="w-24 text-center font-mono text-xs"
        />
        <p v-if="errores.separadorCsv" class="mt-1 text-3xs font-medium text-rose-500">{{ errores.separadorCsv }}</p>
      </div>
      <div class="flex items-center pt-4">
        <UCheckbox v-model="form.csvConCabecera" label="Primera fila contiene encabezados" />
      </div>
    </div>

    <div v-if="!esArchivo" class="space-y-2 border-t border-border-subtle pt-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-semibold text-text-main">Cabeceras HTTP Personalizadas (Tokens / API Keys)</span>
        <UButton
          size="xs"
          variant="outline"
          color="neutral"
          icon="i-lucide-plus"
          class="cursor-pointer text-2xs font-bold"
          @click="form.headers.push({ key: '', referenciaCredencial: '' })"
        >
          Añadir Cabecera
        </UButton>
      </div>
      <div v-for="(cabecera, indice) in form.headers" :key="indice" class="flex items-center gap-2">
        <UInput v-model="cabecera.key" placeholder="Header (ej. x-api-key)" size="xs" class="w-1/3 font-mono text-xs" />
        <UInput
          v-model="cabecera.referenciaCredencial"
          placeholder="Variable autorizada del servidor"
          type="text"
          size="xs"
          class="flex-1 font-mono text-xs"
        />
        <UButton size="xs" variant="ghost" color="error" icon="i-lucide-trash" class="shrink-0 cursor-pointer" @click="form.headers.splice(indice, 1)" />
      </div>
    </div>

    <EtlEndpointProbeCard
      v-if="!esArchivo"
      :conexion="conexion"
      :probe-result="resultadoPrueba"
      :is-loading="probando"
      @test-conexion="emit('probar')"
      @apply-detected-columns="emit('aplicar-columnas', $event)"
    />
  </div>
</template>
