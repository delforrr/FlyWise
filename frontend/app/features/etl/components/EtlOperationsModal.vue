<script setup lang="ts">
import { computed, ref } from 'vue';
import SelectorAeropuerto from '~/shared/components/pickers/SelectorAeropuerto.vue';
import { useServicioOperaciones } from '../composables/useServicioOperaciones';
import type { ProcesoEtl, ServicioOperaciones } from '../types/etl';
import EtlScheduleFields from './EtlScheduleFields.vue';

const props = defineProps<{ servicio: ProcesoEtl | null }>();
const emit = defineEmits<{ close: [] }>();
const { guardar: guardarServicio, aeropuertosTramos, precargarAeropuertos, refresh } = useServicioOperaciones();
const nombre = ref(props.servicio?.nombre ?? '');
const pausado = ref(props.servicio?.pausado ?? true);
const cron = ref(props.servicio?.configuracionProgramacion?.expresionCron ?? '');
const zona = ref(props.servicio?.configuracionProgramacion?.zonaHoraria ?? 'UTC');
const config = ref<ServicioOperaciones>({
  proveedor: 'OAG',
  periodo: '',
  ...props.servicio?.operacion,
});
let siguienteTramo = 0;
const tramos = ref(
  (config.value.tramos ?? [{ origenId: config.value.origenId, destinoId: config.value.destinoId }])
    .map((tramo) => ({ ...tramo, id: siguienteTramo++ })),
);
const guardando = ref(false);
const valido = computed(() => {
  const { proveedor, periodo } = config.value;
  return Boolean(nombre.value.trim() && periodo && (proveedor === 'BTS' ||
    tramos.value.every(({ origenId, destinoId }) => origenId && destinoId && origenId !== destinoId)));
});

precargarAeropuertos(tramos.value.flatMap(({ origenId, destinoId }) => [origenId, destinoId]));

async function guardar() {
  if (guardando.value || !valido.value) return;
  guardando.value = true;
  try {
    const { proveedor, periodo } = config.value;
    const id = props.servicio?.id;
    await guardarServicio({
      nombre: nombre.value,
      pausado: pausado.value,
      proveedor,
      periodo,
      expresionCron: cron.value,
      zonaHoraria: zona.value,
      ...(proveedor === 'OAG' && {
        tramos: tramos.value.map(({ origenId, destinoId }) => ({ origenId, destinoId })),
      }),
    }, id);
    emit('close');
    await refresh();
  } catch {
    // useBackendRequest muestra el error y el formulario conserva los valores.
  } finally {
    guardando.value = false;
  }
}
</script>

<template>
  <UModal
    :open="true" :title="servicio ? 'Editar servicio de operaciones' : 'Nuevo servicio de operaciones'"
    @update:open="open => { if (!open) emit('close') }">
    <template #body>
      <form class="space-y-4" @submit.prevent="guardar">
        <UFormField label="Nombre" required>
          <UInput v-model="nombre" maxlength="120" class="w-full" required />
        </UFormField>
        <UFormField label="Proveedor" required>
          <USelect
            v-model="config.proveedor" :disabled="servicio?.esSistema" :items="[
            { label: 'OAG · Operaciones por tramo', value: 'OAG' },
            { label: 'BTS · Operaciones de EE. UU. por mes', value: 'BTS' },
          ]" class="w-full" />
        </UFormField>
        <UFormField label="Mes para carga manual" description="Los disparos programados usan el último mes cerrado de su zona horaria." required>
          <UInput v-model="config.periodo" type="month" class="w-full" required />
        </UFormField>
        <template v-if="config.proveedor === 'OAG'">
          <fieldset v-for="(tramo, indice) in tramos" :key="tramo.id" class="grid gap-2 sm:grid-cols-2">
            <legend class="mb-1 text-sm font-medium">Tramo {{ indice + 1 }}</legend>
            <UFormField label="Origen" required>
              <SelectorAeropuerto v-model="tramo.origenId" :conocidos="aeropuertosTramos" placeholder="Seleccioná el origen" :label="`Origen del tramo ${indice + 1}`" />
            </UFormField>
            <UFormField label="Destino" required>
              <SelectorAeropuerto v-model="tramo.destinoId" :conocidos="aeropuertosTramos" placeholder="Seleccioná el destino" :label="`Destino del tramo ${indice + 1}`" />
            </UFormField>
            <UButton
              v-if="tramos.length > 1" type="button" size="sm" color="error" variant="ghost"
              @click="tramos.splice(indice, 1)">Quitar tramo {{ indice + 1 }}</UButton>
          </fieldset>
          <UButton
            type="button" variant="outline" color="neutral" :disabled="tramos.length >= 20"
            icon="i-lucide-plus" @click="tramos.push({ id: siguienteTramo++, origenId: undefined, destinoId: undefined })">Agregar tramo</UButton>
        </template>
        <EtlScheduleFields v-model:cron="cron" v-model:zona="zona" />
        <USwitch v-if="servicio" v-model="pausado" label="Pausado" />
        <p v-else class="text-sm text-text-muted">El servicio se crea pausado.</p>
        <div class="flex flex-wrap justify-end gap-2">
          <UButton type="button" color="neutral" variant="outline" @click="emit('close')">Cancelar</UButton>
          <UButton type="submit" :loading="guardando" :disabled="!valido">Guardar</UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>
