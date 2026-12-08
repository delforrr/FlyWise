<script setup lang="ts">
import { ref } from "vue";
import { useConfiguracionServicio } from "~/shared/composables/useConfiguracionServicio";
import type { DefinicionProveedor, ValorServicio } from "~/shared/types/configuracionServicio";
import EtlScheduleFields from "~/shared/components/servicio/EtlScheduleFields.vue";
import WizardCampoError from "~/shared/components/servicio/WizardCampoError.vue";
import WizardModal from "~/shared/components/servicio/WizardModal.vue";

/**
 * Asistente de configuración común a los servicios de indicadores y operaciones (OAG, BTS,
 * EUROCONTROL, ANAC…). Con `servicio` edita; sin él crea. Lo específico de cada proveedor llega
 * por su `DefinicionProveedor`; la persistencia, por `guardar`.
 */
const props = defineProps<{
  proveedores: readonly DefinicionProveedor[];
  servicio?: ValorServicio | null;
  /** Persiste el valor; si rechaza, el asistente queda abierto con lo cargado. */
  guardar: (valor: ValorServicio) => Promise<void>;
  /** El proveedor de un servicio existente no se cambia. */
  fijarProveedor?: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const { form, definicion, pasos, pasoActual, seccionActual, errores, irAPaso, siguiente, anterior, valorParaGuardar } =
  useConfiguracionServicio(props.proveedores, props.servicio ?? null);
const editando = Boolean(props.servicio);
const guardando = ref(false);

async function confirmar() {
  const valor = valorParaGuardar();
  if (!valor || guardando.value) return;
  guardando.value = true;
  try {
    await props.guardar(valor);
    emit("close");
  } catch {
    // useBackendRequest muestra el error y el asistente conserva los valores.
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <WizardModal
    :title="editando ? `Editar: ${servicio?.nombre}` : 'Nuevo servicio'"
    :description="`Configura la identidad, los parámetros de ${definicion.etiqueta} y su programación.`"
    :pasos="pasos"
    :paso-actual="pasoActual"
    :guardando="guardando"
    :texto-guardar="editando ? 'Guardar Cambios' : 'Crear Servicio'"
    @close="emit('close')"
    @ir="irAPaso"
    @anterior="anterior"
    @siguiente="siguiente"
    @guardar="confirmar"
  >
    <div v-show="seccionActual === 'identidad'" class="space-y-4">
      <div>
        <label for="servicio-nombre" class="mb-1 block font-semibold text-text-main">Nombre del Servicio *</label>
        <UInput
          id="servicio-nombre"
          v-model="form.nombre"
          maxlength="120"
          size="sm"
          :color="errores.nombre ? 'error' : undefined"
          class="w-full text-xs"
        />
        <WizardCampoError :mensaje="errores.nombre" />
      </div>
      <fieldset v-if="proveedores.length > 1">
        <legend class="mb-1.5 block font-semibold text-text-main">Proveedor de los datos *</legend>
        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            v-for="opcion in proveedores"
            :key="opcion.id"
            type="button"
            :aria-pressed="form.proveedor === opcion.id"
            :disabled="fijarProveedor"
            class="cursor-pointer rounded-xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-60"
            :class="form.proveedor === opcion.id
              ? 'border-primary bg-primary/5 text-primary shadow-xs'
              : 'border-border-subtle bg-surface-card text-text-main hover:border-border-hover'"
            @click="form.proveedor = opcion.id"
          >
            <span class="mb-1 block text-xs font-bold">{{ opcion.etiqueta }}</span>
            <span class="block text-2xs leading-tight text-text-muted">{{ opcion.descripcion }}</span>
          </button>
        </div>
      </fieldset>
      <p v-else class="text-2xs text-text-muted">{{ definicion.etiqueta }} · {{ definicion.descripcion }}</p>
    </div>

    <div v-if="definicion.paso" v-show="seccionActual === 'parametros'" class="space-y-4">
      <component :is="definicion.paso.componente" v-model="form.parametros" :errores="errores.parametros" />
    </div>

    <div v-show="seccionActual === 'programacion'" class="space-y-4">
      <EtlScheduleFields v-model:cron="form.expresionCron" v-model:zona="form.zonaHoraria" :permitidas="definicion.frecuencias" />
      <WizardCampoError :mensaje="errores.cron" />
      <USwitch v-if="editando" v-model="form.pausado" label="Pausado" />
      <p v-else class="text-sm text-text-muted">El servicio se crea pausado.</p>
    </div>
  </WizardModal>
</template>
