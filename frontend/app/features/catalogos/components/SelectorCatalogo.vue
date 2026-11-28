<script setup lang="ts">
import { useBackendRequest } from "~/shared/composables/useBackendRequest";
import type { ReferenciaCatalogo } from "../schemas/catalogos";

const props = defineProps<{
  recurso: "paises" | "aeropuertos" | "aerolineas";
  referencia?: ReferenciaCatalogo | null;
  disabled?: boolean;
  label: string;
}>();
const modelo = defineModel<string | null>();
const buscar = ref("");
const opciones = ref<ReferenciaCatalogo[]>([]);
const cargando = ref(false);
const error = ref("");
const request = useBackendRequest();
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
watch(
  [() => props.recurso, busquedaRemota],
  ([recurso, busqueda], anterior, limpiar) => {
    if (recurso !== anterior?.[0] || busqueda) opciones.value = [];
    const controller = new AbortController();
    cargando.value = true;
    error.value = "";
    const { signal } = controller;
    async function cargar() {
      try {
        const registros = recurso === "paises"
          ? await request<ReferenciaCatalogo[]>("/paises", { signal })
          : (await request<{ datos: ReferenciaCatalogo[] }>(`/administracion/${recurso}`, {
            query: { busqueda, limite: 20, estado: "vigentes" },
            signal,
          })).datos;
        if (!signal.aborted) opciones.value = registros;
      } catch {
        if (!signal.aborted) error.value = "No pudimos cargar las opciones.";
      } finally {
        if (!signal.aborted) cargando.value = false;
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    limpiar(() => {
      clearTimeout(timer);
      controller.abort();
    });
    if (recurso === anterior?.[0]) timer = setTimeout(cargar, 250);
    else void cargar();
  },
  { immediate: true },
);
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
