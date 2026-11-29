<script setup lang="ts">
import { useCountryLocale } from '~/shared/composables/useCountryLocale';
import { computed } from "vue";
import type { InputCardType } from "~/shared/types/hud";
const { countryName } = useCountryLocale();

export type { InputCardType };

export interface InputCardAirportInfo {
  nombre?: string;
  ciudad?: string;
  pais?: string;
  codigoIsoPais?: string | null;
  iata?: string;
}

interface Props {
  /**
   * Tipo de tarjeta de aeropuerto: 'origen' (Origen) o 'destino' (Destino).
   * @default 'origen'
   */
  type?: InputCardType;

  /**
   * Etiqueta descriptiva visible en el badge superior.
   * Si no se especifica, se asigna automáticamente 'Aeropuerto Origen' o 'Aeropuerto Destino'.
   */
  label?: string;

  /**
   * Código IATA del aeropuerto seleccionado (ej: 'EZE', 'MAD', 'JFK').
   */
  iata?: string | null;

  /**
   * Información del aeropuerto seleccionado (ciudad, país, etc.) para el subtítulo.
   */
  airport?: InputCardAirportInfo | null;

  /**
   * Ícono representativo para la tarjeta.
   * Por defecto: 'i-lucide-plane-takeoff' (origen) o 'i-lucide-plane-landing' (destino).
   */
  icon?: string;

  /**
   * Clases CSS complementarias a aplicar sobre el contenedor de la tarjeta.
   */
  class?: string;
}

const props = withDefaults(defineProps<Props>(), {
  type: "origen",
  label: undefined,
  iata: null,
  airport: null,
  icon: undefined,
  class: "",
});

const isOrigin = computed(() => props.type === "origen");

const resolvedLabel = computed(() => {
  if (props.label) return props.label;
  return isOrigin.value ? "Aeropuerto Origen" : "Aeropuerto Destino";
});

const resolvedIcon = computed(() => {
  if (props.icon) return props.icon;
  return isOrigin.value ? "i-lucide-plane-takeoff" : "i-lucide-plane-landing";
});

const subtitleText = computed(() => {
  if (!props.airport) return "";
  const parts = [props.airport.ciudad, countryName(props.airport.pais ?? '', props.airport.codigoIsoPais)].filter(Boolean);
  return parts.join(", ");
});
</script>

<template>
  <fieldset
    :class="[
      'flex flex-col gap-1.5 sm:gap-2 w-full min-w-0 border-0 p-0 m-0',
      props.class,
    ]"
    :data-type="type"
  >
    <legend class="sr-only">
      {{ resolvedLabel }}
    </legend>

    <!-- Cabecera exterior: Título / Badge de rol (Origen o Destino) -->
    <slot name="header">
      <div class="flex items-center justify-between gap-2 px-1">
        <div
          class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-mono text-2xs sm:text-xs font-semibold uppercase tracking-wider"
          :class="
            isOrigin
              ? 'bg-primary/10 text-primary border border-primary/25'
              : 'bg-secondary/10 text-secondary border border-secondary/25'
          "
        >
          <UIcon :name="resolvedIcon" class="size-3.5 shrink-0" />
          <span>{{ resolvedLabel }}</span>
        </div>

        <slot name="header-right" />
      </div>
    </slot>

    <!-- Contenedor interactivo de la tarjeta de aeropuerto -->
    <div
      class="relative flex flex-col rounded-xl border border-border-subtle bg-surface-card/90 dark:bg-surface-card/75 backdrop-blur-md shadow-xs p-3 sm:p-4 md:p-5 gap-2.5 sm:gap-3 transition-all duration-200 hover:border-primary/50 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/40"
      :data-type="type"
    >
      <!-- Cuerpo interactivo: Badge IATA + Slot de Input Ghost + Subtítulo -->
      <div class="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        <!-- Badge IATA si está seleccionado, o ícono placeholder cuando está vacío -->
        <slot name="iata">
          <div
            v-if="iata"
            class="flex items-center justify-center font-mono font-bold shrink-0 size-11 sm:size-13 md:size-14 text-sm sm:text-base md:text-lg rounded-xl bg-surface-accent border border-border-subtle text-primary shadow-xs"
          >
            {{ iata }}
          </div>
          <div
            v-else
            class="flex items-center justify-center shrink-0 size-11 sm:size-13 md:size-14 rounded-xl bg-surface-accent/60 border border-border-subtle/60 text-text-muted"
            :title="`Seleccionar ${resolvedLabel.toLowerCase()}`"
          >
            <UIcon :name="resolvedIcon" class="size-4 sm:size-5 opacity-60" />
          </div>
        </slot>

        <!-- Contenedor del Input principal y detalles -->
        <div class="flex flex-col flex-1 min-w-0">
          <slot />

          <!-- Subtítulo de ubicación (Ciudad, País) -->
          <slot name="subtitle">
            <p
              v-if="subtitleText"
              class="text-2xs sm:text-xs text-text-muted px-1 sm:px-2.5 pt-0.5 truncate flex items-center gap-1.5 font-mono"
            >
              <UIcon
                name="i-lucide-map-pin"
                class="size-3 text-text-dim shrink-0"
              />
              <span class="truncate">{{ subtitleText }}</span>
            </p>
          </slot>
        </div>
      </div>

      <slot name="footer" />
    </div>
  </fieldset>
</template>
