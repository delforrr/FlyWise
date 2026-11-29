<script setup lang="ts">
import type { ReferenciaCatalogo } from "../schemas/catalogos";
import type { RecursoReferencia } from "../services/catalogosService";
import { useReferenciasCatalogo } from "../composables/useReferenciasCatalogo";

const props = defineProps<{
  recurso: Exclude<RecursoReferencia, "rutas">;
  referencia?: ReferenciaCatalogo | null;
  disabled?: boolean;
  label: string;
}>();
const modelo = defineModel<string | null>();
const buscar = ref("");
const { opciones, cargando, error, vigilar } = useReferenciasCatalogo();
const items = computed(() => {
  const registros =
    props.referencia &&
    !opciones.value.some((r) => r.id === props.referencia?.id)
      ? [props.referencia, ...opciones.value]
      : opciones.value;
  return registros.map((r) => ({
    value: r.id,
    label: [r.iata, r.nombre].filter(Boolean).join(" · "),
  }));
});
type Opcion = (typeof items.value)[number];
const ultimaSeleccion = ref<Opcion>();
const seleccion = computed({
  get: () =>
    items.value.find((item) => item.value === modelo.value) ??
    (ultimaSeleccion.value?.value === modelo.value ? ultimaSeleccion.value : undefined),
  set: (item: Opcion | null | undefined) => {
    ultimaSeleccion.value = item ?? undefined;
    modelo.value = item?.value ?? null;
  },
});
const busquedaRemota = computed(() =>
  props.recurso === "paises" || buscar.value === seleccion.value?.label
    ? ""
    : buscar.value.trim(),
);
vigilar(() => props.recurso, () => busquedaRemota.value);
</script>

<template>
  <UInputMenu
    v-model="seleccion"
    v-model:search-term="buscar"
    :items="items"
    by="value"
    :aria-label="label"
    :loading="cargando"
    :disabled="disabled"
    :ignore-filter="recurso !== 'paises'"
    placeholder="Buscar…"
    class="w-full"
    open-on-click
    clear
  />
  <p v-if="error" role="alert" class="mt-1 text-sm text-error">{{ error }}</p>
</template>
