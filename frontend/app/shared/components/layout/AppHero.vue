<script setup lang="ts">
import { formatearPorcentaje } from "~/shared/utils/formato";
import { nombreMes } from "~/shared/utils/mesObservado";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";

interface Props {
  compact?: boolean;
  class?: string;
}

const props = withDefaults(defineProps<Props>(), {
  compact: false,
  class: "",
});

const { resumen, cargando, error, sinDatos, cargar } = useResumenRed();
onMounted(() => { void cargar(); });
const periodo = computed(() => (resumen.value?.periodo ? nombreMes(resumen.value.periodo).toLowerCase() : null));
const claseNivel = computed(() => PRESENTACION_NIVEL[resumen.value?.nivel ?? 'SIN_DATOS']?.texto ?? 'text-text-main');
</script>

<template>
  <div
    :class="[
      'relative flex flex-col justify-center w-full max-w-3xl lg:max-w-none px-2 sm:px-4 lg:px-0 py-2 sm:py-4 lg:py-0',
      props.class,
    ]"
  >
    <div class="relative z-10 flex flex-col gap-4 sm:gap-6">
      <!-- Título -->
      <div class="flex flex-col gap-2 mb-10 lg:mb-5">
        <h1
          class="text-3xl sm:text-5xl lg:text-[3.25rem] font-display font-extrabold tracking-[-0.035em] text-text-main leading-[1.08] text-balance"
        >
          Puntualidad de Vuelos y
          <span class="text-primary block sm:inline">
            Confiabilidad Histórica Mensual</span
          >
        </h1>

        <p
          class="text-sm sm:text-base text-text-muted max-w-2xl leading-relaxed mt-1"
        >
          Mirá cuánto se demoran los vuelos de cada ruta y aerolínea.
          Conocé la puntualidad histórica de la ruta que vas a volar.
        </p>
      </div>

      <!-- Features -->
      <div class="hidden lg:flex flex-col gap-3 pt-1">
        <!-- Grid Asimétrico en Desktop -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <!-- Bento 1: Rutas y Radar (Col 7) -->
          <div
            class="sm:col-span-7 p-4 rounded-2xl bg-surface-card dark:bg-surface-card/70 border border-border-subtle hover:border-primary/50 backdrop-blur-xl shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between gap-3 group"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <div
                  class="p-2 rounded-xl bg-primary/10 text-primary border border-primary/20 group-hover:scale-105 transition-transform"
                >
                  <UIcon name="i-lucide-globe" class="size-4.5 shrink-0" />
                </div>
                <div>
                  <h3
                    class="text-xs font-mono uppercase tracking-wider text-text-dim"
                  >
                    Exploración Global
                  </h3>
                  <h2 class="text-sm font-semibold text-text-main">
                    Mapa Interactivo
                  </h2>
                </div>
              </div>
            </div>
            <p class="text-xs text-text-muted leading-relaxed">
              Mirá en el mapa el estado de los vuelos comerciales de acuerdo a
              un esquema de colores basado en el puntaje general.
            </p>
          </div>

          <!-- Calculo OTP-15 (Col 5) -->
          <div
            class="sm:col-span-5 p-4 rounded-2xl bg-surface-card dark:bg-surface-card/70 border border-border-subtle hover:border-success/50 backdrop-blur-xl shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between gap-2 group"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2.5">
                <div
                  class="p-2 rounded-xl bg-success/10 text-success border border-success/20 group-hover:scale-105 transition-transform"
                >
                  <UIcon
                    name="i-lucide-check-circle"
                    class="size-4.5 shrink-0"
                  />
                </div>
                <h3
                  class="text-xs font-mono uppercase tracking-wider text-text-dim"
                >
                  Llegan a horario
                </h3>
              </div>
            </div>
            <div class="flex flex-col gap-0.5" :aria-busy="cargando" aria-live="polite">
              <p v-if="cargando || (!resumen && !error)" class="text-xs text-text-muted">
                Cargando el promedio de la red…
              </p>
              <p v-else-if="error" class="text-xs text-text-muted">
                El promedio de la red no está disponible por ahora.
              </p>
              <p v-else-if="sinDatos" class="text-xs text-text-muted">
                Todavía no hay puntualidad publicada.
              </p>
              <template v-else-if="resumen">
                <div class="flex items-center gap-2">
                  <span
                    class="text-2xl font-display font-extrabold tracking-tight tabular-nums leading-none"
                    :class="claseNivel"
                    data-testid="otp-red"
                    >{{ resumen.otp15 == null ? "—" : formatearPorcentaje(resumen.otp15) }}</span
                  >
                  <span class="text-xs text-text-muted">Promedio de la red · {{ periodo }}</span>
                </div>
              </template>
            </div>
          </div>
          <!-- Destinos turísticos (Col 12) -->
          <div
            class="sm:col-span-12 p-4 rounded-2xl bg-surface-card dark:bg-surface-card/70 border border-border-subtle hover:border-warning/50 backdrop-blur-xl shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between gap-3 group"
          >
            <div class="flex items-center gap-2.5">
              <div
                class="p-2 rounded-xl bg-warning/10 text-warning border border-warning/20 group-hover:scale-105 transition-transform"
              >
                <UIcon name="i-lucide-palmtree" class="size-4.5 shrink-0" />
              </div>
              <div>
                <h3
                  class="text-xs font-mono uppercase tracking-wider text-text-dim"
                >
                  Planificá tu viaje
                </h3>
                <h2 class="text-sm font-semibold text-text-main">
                  Destinos Turísticos
                </h2>
              </div>
            </div>
            <p class="text-xs text-text-muted leading-relaxed">
              Descubrí destinos turísticos y consultá la puntualidad histórica
              de las rutas que te llevan hasta ahí.
            </p>
          </div>
        </div>

        <!-- Enlace a GitHub con contraste mejorado (Oculto en móviles < sm) -->
        <div class="hidden lg:flex items-center gap-3 pt-1">
          <span class="text-xs text-text-muted font-mono"
            >// Dejá tu estrella:</span
          >
          <ULink
            to="https://github.com/delforrr/FlyWise"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-text-main hover:text-primary transition-colors py-1.5 px-3 rounded-xl bg-surface-card dark:bg-surface-card/80 hover:bg-surface-accent border border-border-subtle shadow-2xs"
            aria-label="Repositorio de FlyWise en GitHub"
          >
            <UIcon
              name="i-lucide-github"
              class="size-4 shrink-0 text-text-main"
            />
            <span>delforrr/FlyWise</span>
            <UIcon name="i-lucide-external-link" class="size-3 text-text-dim" />
          </ULink>
        </div>
      </div>
    </div>
  </div>
</template>
