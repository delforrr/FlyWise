<script setup lang="ts">
import { formatearCantidad } from "~/shared/utils/formato";
import { TAMANOS_LOTE, type FormularioPipeline } from "../../utils/pipelineWizard";
import EtlScheduleFields from "~/shared/components/servicio/EtlScheduleFields.vue";

const form = defineModel<FormularioPipeline>("form", { required: true });
defineProps<{ esArchivo: boolean; mostrarProgramacion: boolean; errorCron: string; creando: boolean }>();

/** Reintentos ofrecidos; un valor guardado fuera de la lista también se muestra. */
const REINTENTOS = [
  { valor: 1, label: "1 reintento" },
  { valor: 2, label: "2 reintentos (Backoff exponencial)" },
  { valor: 5, label: "5 reintentos" },
];
const opcionesReintentos = computed(() => {
  const items = REINTENTOS.map((r) => ({ label: r.label, value: r.valor }));
  const actual = form.value.maximoReintentos;
  return items.some((i) => i.value === actual) ? items : [{ label: `${actual} reintentos`, value: actual }, ...items];
});
const cantidad = (filas: number) => `${formatearCantidad(filas)} filas`;
</script>

<template>
  <div class="space-y-4">
    <EtlScheduleFields v-if="mostrarProgramacion && !esArchivo" v-model:cron="form.cron" v-model:zona="form.zona" />
    <p v-else-if="esArchivo" class="text-sm text-text-muted">
      Sin programación: el servicio se ejecuta cada vez que subís un archivo desde Servicios.
    </p>
    <p v-if="errorCron" class="text-sm text-error">{{ errorCron }}</p>
    <p v-if="creando" class="text-sm text-text-muted">El servicio se crea pausado.</p>

    <div class="space-y-2 rounded-xl border border-border-subtle bg-surface-card p-3.5">
      <div class="flex items-center justify-between">
        <div>
          <span class="block text-xs font-bold text-text-main">Filas por tanda</span>
          <span class="text-xs text-text-muted">Los datos se guardan de a tandas. El valor sugerido sirve en casi todos los casos.</span>
        </div>
        <UBadge color="primary" variant="subtle" size="sm" class=" font-bold">{{ cantidad(form.tamanoLote) }}</UBadge>
      </div>
      <UFieldGroup class="flex w-full">
        <UButton
          v-for="tamano in TAMANOS_LOTE"
          :key="tamano"
          :variant="form.tamanoLote === tamano ? 'solid' : 'outline'"
          :color="form.tamanoLote === tamano ? 'primary' : 'neutral'"
          size="xs"
          class="flex-1 cursor-pointer justify-center"
          @click="form.tamanoLote = tamano"
        >
          {{ cantidad(tamano) }}
        </UButton>
      </UFieldGroup>
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="etl-maximoReintentos" class="mb-1 block text-xs font-semibold text-text-muted">Reintentos si falla:</label>
        <USelect
          id="etl-maximoReintentos"
          v-model="form.maximoReintentos"
          :items="opcionesReintentos"
          size="sm"
          class="w-full"
        />
      </div>
    </div>
  </div>
</template>
