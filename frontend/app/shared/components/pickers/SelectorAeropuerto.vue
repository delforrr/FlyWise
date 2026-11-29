<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { useBusquedaAeropuertos } from "../../composables/useBusquedaAeropuertos";
import { useCountryLocale } from "../../composables/useCountryLocale";
import type { Aeropuerto } from "../../types/airport";
import type { ReferenciaCatalogo } from "../../types/referencia";

/**
 * Único selector de aeropuertos: busca entre los vigentes por código, nombre o localidad.
 * - 'form': formularios y filtros administrativos (por defecto).
 * - 'hud': compacto para la barra del mapa; muestra código y ciudad.
 * - 'hero': transparente, para embeber en InputCard; muestra nombre y código.
 * - 'drawer': táctil y amplio para el drawer móvil y modales.
 */
type Modo = "form" | "hud" | "hero" | "drawer";
const props = withDefaults(
  defineProps<{
    mode?: Modo;
    placeholder?: string;
    icon?: string;
    /** Nombre accesible cuando no hay un label visible asociado. */
    label?: string;
    disabled?: boolean;
    /** Aeropuertos que el consumidor ya conoce, para mostrar la selección vigente. */
    conocidos?: Aeropuerto[];
    /** Selección vigente de un registro, cuando no está entre los conocidos. */
    referencia?: ReferenciaCatalogo | null;
  }>(),
  { mode: "form", placeholder: undefined, icon: undefined, label: undefined, conocidos: () => [], referencia: null },
);
const modelo = defineModel<string | null | undefined>();
const emit = defineEmits<{ elegido: [aeropuerto: Aeropuerto] }>();
const { countryName } = useCountryLocale();

interface Opcion { id: string; codigo: string; nombre: string; ciudad: string; pais: string; label: string }

function etiqueta(codigo: string, nombre: string, ciudad: string) {
  if (props.mode === "hero") return `${nombre} [${codigo}]`;
  if (props.mode === "form") return `${codigo} · ${nombre}`;
  return `${codigo} — ${ciudad || nombre}`;
}
const desdeAeropuerto = (a: Aeropuerto): Opcion => ({
  id: a.id, codigo: a.iata, nombre: a.nombre, ciudad: a.ciudad,
  pais: countryName(a.pais, a.codigoIsoPais), label: etiqueta(a.iata, a.nombre, a.ciudad),
});
const desdeReferencia = (r: ReferenciaCatalogo): Opcion => {
  const codigo = r.iata ?? r.nombre;
  return { id: r.id, codigo, nombre: r.nombre, ciudad: "", pais: "", label: etiqueta(codigo, r.nombre, "") };
};

const termino = ref("");
const abierto = ref(false);
// La última elección se recuerda para conservar su etiqueta cuando cambian los resultados.
const ultima = shallowRef<Aeropuerto>();
const seleccion = computed<Opcion | undefined>({
  get() {
    if (!modelo.value) return;
    const id = modelo.value;
    const aeropuerto = [ultima.value, ...props.conocidos].find((a) => a?.id === id);
    if (aeropuerto) return desdeAeropuerto(aeropuerto);
    return props.referencia?.id === id ? desdeReferencia(props.referencia) : undefined;
  },
  set(opcion) {
    const aeropuerto = resultados.value.find((a) => a.id === opcion?.id);
    if (aeropuerto) {
      ultima.value = aeropuerto;
      emit("elegido", aeropuerto);
    }
    modelo.value = opcion?.id;
  },
});
const { resultados, buscando, fallo } = useBusquedaAeropuertos(() =>
  abierto.value && termino.value !== seleccion.value?.label ? termino.value : "",
);
const opciones = computed(() => resultados.value.map(desdeAeropuerto));

const textoGuia = computed(() => props.placeholder ?? {
  form: "Buscar aeropuerto…",
  hero: "Aeropuerto, IATA o Ciudad",
  drawer: "Seleccionar aeropuerto",
  hud: "Aeropuerto o Ciudad",
}[props.mode]);
const tamano = computed(() => ({ form: "md", hero: "xl", drawer: "lg", hud: "sm" } as const)[props.mode]);
const clases = computed(() => ({
  form: "w-full",
  hero: "w-full flex-1",
  drawer: "w-full font-mono font-semibold border-none",
  hud: "flex-1 basis-0 min-w-0 font-mono font-semibold text-xs sm:text-sm border-none",
})[props.mode]);

const LIMPIAR = "text-text-muted hover:text-text-main transition-colors cursor-pointer";
const CONTENIDO = "w-max min-w-(--reka-combobox-trigger-width) max-w-[min(90vw,36rem)] shadow-2xl backdrop-blur-xl border border-border-subtle z-50";
const ui = computed(() => {
  const comun = { trailingClear: LIMPIAR, content: CONTENIDO, itemLabel: "w-full min-w-0" };
  if (props.mode === "hero") return {
    ...comun,
    base: "bg-transparent! hover:bg-transparent! focus:bg-transparent! active:bg-transparent! border-0! ring-0! shadow-none! focus-visible:ring-0! text-text-main font-semibold text-sm sm:text-base ps-1 sm:ps-2.5 pe-9 sm:pe-10 truncate",
    trailing: "pe-2 sm:pe-3",
  };
  if (props.mode === "hud") return { ...comun, base: "truncate font-mono font-semibold text-xs sm:text-sm", trailing: "pe-1.5 sm:pe-2" };
  return { ...comun, trailing: "pe-2" };
});
</script>

<template>
  <UInputMenu
    v-model="seleccion"
    v-model:open="abierto"
    v-model:search-term="termino"
    :loading="buscando"
    :items="opciones"
    by="id"
    label-key="label"
    ignore-filter
    clear
    :aria-label="label"
    :disabled="disabled"
    :placeholder="textoGuia"
    :icon="icon"
    :size="tamano"
    :variant="mode === 'hero' ? 'ghost' : mode === 'form' ? 'outline' : 'soft'"
    :arrow="mode !== 'hero'"
    :trailing-icon="mode === 'hero' ? false : undefined"
    :class="clases"
    :ui="ui"
    @clear="modelo = undefined"
  >
    <template #empty>
      {{ fallo ? "No se pudieron buscar aeropuertos." : "Escribí al menos dos letras del código, nombre o ciudad." }}
    </template>
    <template #item-label="{ item }">
      <div class="flex w-full min-w-0 items-center justify-between gap-3">
        <span class="truncate text-xs font-medium text-text-main sm:text-sm">{{ item.nombre }}</span>
        <span class="shrink-0 rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-2xs font-bold tracking-wider text-primary sm:text-xs">
          {{ item.codigo }}
        </span>
      </div>
    </template>
    <template #item-description="{ item }">
      <div class="flex items-center gap-1.5 truncate text-2xs text-text-muted sm:text-xs">
        <UIcon name="i-lucide-map-pin" class="size-3 shrink-0 text-text-dim" />
        <span class="truncate">{{ item.pais }}, {{ item.ciudad }}</span>
      </div>
    </template>
  </UInputMenu>
</template>
