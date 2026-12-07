<script setup lang="ts">
import { useCopiado } from "~/shared/composables/useCopiado";
import { ref, computed, watch } from "vue";
import type { ProcesoEtl } from "../types/etl";
import type { MuestraDescartada } from "~/shared/types/ejecucion";
import { useEtlData } from '../composables/useEtlData';
import { explicarMotivo, resumirMotivos } from '../utils/motivosDescarte';

interface Props {
  isOpen: boolean;
  proceso: ProcesoEtl | null;
  /** Muestras del intento vigente, ya leídas por quien abre el modal. */
  muestras: MuestraDescartada[];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  close: [];
}>();

const fieldFilter = ref<string>("all");
const selectedAttempt = ref(0);
const samplesLoading = ref(false);
const { loadSamples } = useEtlData();
const toast = useToast();
const attemptOptions = computed(() => Array.from({ length: (props.proceso?.intento ?? 0) + 1 }, (_, value) => ({ value, label: value === 0 ? 'Anteriores' : `Intento ${value}` })));
// Elegir otro intento lee sus muestras aquí; un proceso nuevo vuelve a las que llegan por prop.
const muestrasIntento = ref<MuestraDescartada[] | null>(null);
// Las filas que no fallaron en un campo puntual se agrupan como "registro".
const muestras = computed(() =>
  (muestrasIntento.value ?? props.muestras).map(muestra => ({ ...muestra, campo: muestra.campo ?? "registro" })));
watch(() => [props.proceso?.latestJobId, props.proceso?.intento], () => {
  selectedAttempt.value = props.proceso?.intento ?? 0;
  muestrasIntento.value = null;
}, { immediate: true });
async function selectAttempt(value: number) {
  if (!props.proceso || samplesLoading.value) return;
  samplesLoading.value = true;
  try {
    muestrasIntento.value = await loadSamples(props.proceso, value);
    selectedAttempt.value = value;
    fieldFilter.value = 'all';
  } catch { toast.add({ title: 'No se pudieron cargar las muestras del intento', color: 'error' }); }
  finally { samplesLoading.value = false; }
}
const { copiado: copiedRecordId, copiar } = useCopiado();

const resumen = computed(() => resumirMotivos(muestras.value));

const uniqueFields = computed<string[]>(() => {
  const fields = new Set(muestras.value.map((s) => s.campo));
  return Array.from(fields);
});

const fieldOptions = computed(() => {
  const total = muestras.value.length;
  const options = [{ label: `Todos los datos (${total})`, value: "all" }];
  for (const f of uniqueFields.value) {
    options.push({ label: f, value: f });
  }
  return options;
});

const filteredSamples = computed(() => {
  if (fieldFilter.value === "all") return muestras.value;
  return muestras.value.filter(
    (s) => s.campo === fieldFilter.value,
  );
});


function exportDiscardedCsv() {
  if (!props.proceso || typeof window === "undefined") return;

  const headers = [
    "Attempt",
    "RowIndex",
    "Field",
    "Reason",
    "RawSample",
    "Timestamp",
  ];
  const rows = muestras.value.map((s) => [
    s.intento ?? 0,
    s.numeroFila,
    `"${s.campo}"`,
    `"${s.motivo.replaceAll('"', '""')}"`,
    `"${s.muestraOriginal.replaceAll('"', '""')}"`,
    `"${s.creadoEn}"`,
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join(
    "\n",
  );
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `flywise-discarded-${props.proceso.id}-${Date.now()}.csv`,
  );
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <UModal
    :open="isOpen && !!proceso"
    :title="`Filas descartadas — ${proceso?.nombre ?? ''}`"
    description="Filas que no se pudieron cargar, con el motivo y qué hacer."
    :ui="{
      content:
        'sm:max-w-2xl bg-surface-card border border-border-subtle rounded-2xl shadow-2xl',
    }"
    @update:open="
      (val: boolean) => {
        if (!val) emit('close');
      }
    "
  >
    <template #body>
      <div v-if="proceso" class="space-y-4">
        <USelect :model-value="selectedAttempt" :items="attemptOptions" :disabled="samplesLoading" :loading="samplesLoading" aria-label="Intento de ejecución" @update:model-value="selectAttempt" />
        <!-- Resumen y Filtro de Campo -->
        <div
          class="p-3.5 rounded-xl bg-surface-accent border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
        >
          <div>
            <span class="text-text-muted">Ejemplos guardados:</span>
            <span
              class="font-bold text-text-main ml-1.5 font-mono tabular-nums"
            >
              {{ muestras.length }} filas
            </span>
          </div>

          <div class="flex items-center gap-2 font-mono">
            <span class="text-text-dim text-2xs">Filtrar por dato:</span>
            <USelect
              v-model="fieldFilter"
              :items="fieldOptions"
              size="xs"
              class="w-52 font-mono text-2xs"
            />
          </div>
        </div>

        <ul v-if="resumen.length" class="space-y-2" aria-label="Motivos más frecuentes">
          <li v-for="grupo in resumen" :key="grupo.titulo" class="rounded-lg border border-border-subtle p-3 text-sm">
            <p class="font-semibold">{{ grupo.titulo }} <span class="font-normal text-text-muted">· {{ grupo.cantidad }} de las {{ muestras.length }} revisadas</span></p>
            <p class="text-text-muted">{{ grupo.accion }}</p>
          </li>
        </ul>

        <!-- Listado de registros con detalle comprensible -->
        <div class="space-y-3 max-h-80 overflow-y-auto pr-1 font-feature-tech">
          <div
            v-for="record in filteredSamples"
            :key="record.id"
            class="p-3.5 rounded-xl border border-border-subtle bg-surface-card text-xs space-y-2.5 shadow-xs"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-mono font-bold text-text-main">
                  Fila #{{ record.numeroFila }}
                </span>
                <UBadge
                  color="warning"
                  variant="subtle"
                  size="sm"
                  class="font-mono text-3xs"
                >
                  Dato: {{ record.campo }}
                </UBadge>
              </div>


            </div>

            <!-- Explicación amigable -->
            <p class="text-text-main font-medium leading-relaxed">
              {{ explicarMotivo(record.motivo).titulo }}
            </p>

            <!-- Datos crudos recibidos con botón de copia rápida UButton -->
            <div class="relative group">
              <div
                class="p-2.5 rounded-lg bg-surface-accent border border-border-subtle font-mono text-2xs text-text-dim break-all pr-20"
              >
                {{ record.muestraOriginal }}
              </div>
              <UButton
                size="xs"
                variant="subtle"
                color="neutral"
                :icon="
                  copiedRecordId === record.id
                    ? 'i-lucide-check'
                    : 'i-lucide-copy'
                "
                :label="copiedRecordId === record.id ? 'Copiado' : 'Copiar'"
                class="absolute top-2 right-2 text-3xs font-mono cursor-pointer"
                :class="{ 'text-emerald-500': copiedRecordId === record.id }"
                title="Copiar datos crudos"
                @click="copiar(record.muestraOriginal, record.id)"
              />
            </div>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div
        class="w-full flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-xs"
      >
        <UButton
          size="xs"
          variant="outline"
          color="neutral"
          icon="i-lucide-download"
          class="border-border-subtle cursor-pointer"
          @click="exportDiscardedCsv"
        >
          Descargar ejemplos (.CSV)
        </UButton>

        <div class="flex items-center gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            size="sm"
            class="text-xs cursor-pointer"
            @click="emit('close')"
          >
            Cerrar
          </UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
