<script setup lang="ts">
import { computed, ref } from 'vue';
import { describirProgramacion } from '~/shared/utils/programacion';

export type Frecuencia = 'manual' | 'daily' | 'weekly' | 'monthly' | 'custom';

const cron = defineModel<string>('cron', { required: true });
/** Frecuencias ofrecidas; un servicio que solo corre una vez por mes no admite "diaria". */
const props = defineProps<{ permitidas?: readonly Frecuencia[] }>();
const zona = defineModel<string>('zona', { required: true });
const cronInicial = cron.value;
const partes = /^(\d{1,2}) (\d{1,2}) (\*|1) \* (\*|0)$/.exec(cronInicial);
const frecuencia = ref<Frecuencia>(!cronInicial ? 'manual' : !partes ? 'custom'
  : partes[3] === '1' && partes[4] === '*' ? 'monthly'
  : partes[3] === '*' && partes[4] === '0' ? 'weekly'
  : partes[3] === '*' && partes[4] === '*' ? 'daily' : 'custom');
const hora = ref(partes ? `${partes[2]!.padStart(2, '0')}:${partes[1]!.padStart(2, '0')}` : '04:00');
const personalizada = ref(frecuencia.value === 'custom' ? cronInicial : '');
const zonas = computed(() => [...new Set(['UTC', 'America/Argentina/Buenos_Aires',
  zona.value, ...Intl.supportedValuesOf('timeZone')])].filter(Boolean));
const todas = [
  { label: 'Solo manual', value: 'manual' },
  { label: 'Diaria', value: 'daily' },
  { label: 'Semanal · domingo', value: 'weekly' },
  { label: 'Mensual · día 1', value: 'monthly' },
  { label: 'Personalizada', value: 'custom' },
] as const;
const frecuencias = computed(() => todas.filter(({ value }) => !props.permitidas
  || props.permitidas.includes(value) || value === frecuencia.value));

function actualizar() {
  if (frecuencia.value === 'manual') {
    cron.value = '';
    return;
  }
  if (frecuencia.value === 'custom') {
    cron.value = personalizada.value;
    return;
  }
  const [horas, minutos] = hora.value.split(':').map(Number);
  const dias = frecuencia.value === 'monthly' ? '1 * *' : frecuencia.value === 'weekly' ? '* * 0' : '* * *';
  cron.value = `${minutos} ${horas} ${dias}`;
}
</script>

<template>
  <fieldset class="space-y-3">
    <legend class="mb-2 text-sm font-semibold">Programación</legend>
    <div class="grid gap-3 sm:grid-cols-2">
      <UFormField label="Frecuencia" name="frecuencia">
        <USelect
          v-model="frecuencia" :items="[...frecuencias]" class="w-full"
          @update:model-value="actualizar" />
      </UFormField>
      <UFormField v-if="frecuencia !== 'manual' && frecuencia !== 'custom'" label="Horario" name="horario" required>
        <UInput v-model="hora" type="time" class="w-full" required @update:model-value="actualizar" />
      </UFormField>
    </div>
    <UFormField
      v-if="frecuencia === 'custom'" label="Expresión cron" name="expresionCron" required
      :help="personalizada ? `Se ejecutará: ${describirProgramacion(personalizada, zona)}.` : 'Cinco campos: minuto, hora, día, mes y día de la semana.'">
      <UInput
        v-model="personalizada" placeholder="0 4 15 * *" maxlength="100" class="w-full"
        required @update:model-value="actualizar" />
    </UFormField>
    <UFormField v-if="frecuencia !== 'manual'" label="Zona horaria" name="zonaHoraria" required>
      <USelectMenu v-model="zona" :items="zonas" aria-label="Zona horaria" class="w-full" />
    </UFormField>
  </fieldset>
</template>
