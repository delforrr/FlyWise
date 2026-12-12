<script setup lang="ts">
import { formatearPorcentaje, formatearDistancia } from "~/shared/utils/formato";
import { computed, ref, watch } from "vue";
import type { TabsItem } from "@nuxt/ui";
import { useRouteContext } from "../../composables/useRouteContext";
import { useTendenciaRuta } from "../../composables/useTendenciaRuta";
import GraficoTendencia from "~/shared/components/data/GraficoTendencia.vue";
import SparklineOtp from "~/shared/components/data/SparklineOtp.vue";
import type { FlightRoute } from "~/shared/types/route";
import RouteActividad from "./RouteActividad.vue";
import RoutePuntualidadAeropuertos from "./RoutePuntualidadAeropuertos.vue";
import RouteMetricDetails from "./RouteMetricDetails.vue";
import { resumenCancelacion, textoDemora } from "~/shared/utils/metricasTramo";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
import { useFiltroPuntualidad } from "~/features/map/composables/useFiltroPuntualidad";

const props = defineProps<{
  route: FlightRoute;
}>();

const context = useRouteContext(() => props.route);
const { delPar, serie } = useTendenciaRuta(() => props.route);
const mesesConDato = computed(() => delPar.value.filter((p) => p.otp15 !== null));
// Con un solo mes no hay tendencia que mostrar.
const hayTendencia = computed(() => mesesConDato.value.length > 1);
/** Puntos porcentuales entre los dos últimos meses publicados. */
const variacion = computed(() => {
  const [previo, ultimo] = mesesConDato.value.slice(-2);
  const puntos = Math.round((ultimo?.otp15 ?? 0) - (previo?.otp15 ?? 0));
  return puntos ? `${puntos > 0 ? "▲" : "▼"} ${Math.abs(puntos)} pts` : "= sin cambio";
});
const selectedTab = ref<string | number>("otp");
const hayPuntualidad = computed(() => {
  const { otp15, tasaCancelacion } = props.route.puntualidad.resultado;
  return otp15 !== null || tasaCancelacion !== null || delPar.value.some((p) => p.otp15 !== null);
});
const tabs = computed<TabsItem[]>(() => {
  const items: TabsItem[] = [];
  if (context.value?.actividad) items.push({ label: "Actividad ANAC", value: "actividad", slot: "actividad" });
  if (context.value?.indicadores.length) items.push({ label: "EUROCONTROL", value: "indicadores", slot: "indicadores" });
  // Sin OTP-15 propio la pestaña solo aparece si no hay otro dato que mostrar.
  if (hayPuntualidad.value || !items.length) items.unshift({ label: "Puntualidad", value: "otp", slot: "otp" });
  return items;
});
watch(tabs, (items) => {
  if (!items.some(item => item.value === selectedTab.value)) selectedTab.value = String(items[0]!.value);
}, { immediate: true });

// Las aerolíneas con OTP publicado se pueden elegir; la elección filtra el mapa completo.
// Las opciones las carga el selector de mes del encabezado.
const { filtro, opciones } = useFiltroPuntualidad();
const idPorIata = computed(() => new Map(
  (opciones.value?.aerolineas ?? []).flatMap(({ id, iata }) => (iata ? [[iata, id] as const] : [])),
));
const LIMITE_AEROLINEAS = 5;
const verTodas = ref(false);
const aerolineasVisibles = computed(() => verTodas.value
  ? props.route.aerolineas
  : props.route.aerolineas.slice(0, LIMITE_AEROLINEAS));
const ocultas = computed(() => Math.max(0, props.route.aerolineas.length - LIMITE_AEROLINEAS));
function elegirAerolinea(iata: string) {
  const id = idPorIata.value.get(iata);
  if (id) filtro.value.aerolineaId = filtro.value.aerolineaId === id ? "" : id;
}

const resultado = computed(() => props.route.puntualidad.resultado);
const estiloOtp = computed(() => PRESENTACION_NIVEL[resultado.value.nivel]);
</script>

<template>
  <div
    class="flex flex-col gap-2.5 p-3.5 rounded-xl bg-surface-accent/80 dark:bg-surface-card/85 border border-border-subtle shadow-xs"
  >
    <!-- 1. Banner de Vuelo Directo con Estética Aeronáutica Elevada -->
    <div
      class="flex items-center justify-between p-2.5 rounded-xl bg-surface-base/80 dark:bg-surface-elevated/70 border border-border-subtle/70 shadow-xs relative overflow-hidden border-l-4"
      :class="estiloOtp.borde"
    >
      <div class="flex items-center gap-2.5">
        <div
          class="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0 shadow-xs"
        >
          <UIcon name="i-lucide-plane-takeoff" class="w-4 h-4" />
        </div>
        <span class="text-xs font-bold font-mono tracking-tight text-text-main">
          Vuelo directo
        </span>
      </div>

      <OtpBadge :nivel="resultado.nivel" :otp15="resultado.otp15" class="shrink-0" />
    </div>

    <!-- 2. Distancia de ruta -->
    <div class="text-2xs font-mono">
      <div
        class="flex items-center justify-between p-2 rounded-lg bg-surface-base/50 border border-border-subtle/40"
      >
        <span class="text-text-dim flex items-center gap-1">
          <UIcon name="i-lucide-navigation" class="w-3.5 h-3.5" />
          <span>Distancia:</span>
        </span>
        <span class="font-bold text-text-main tabular-nums">
          {{ formatearDistancia(route.distanciaKm) }}
        </span>
      </div>

    </div>

    <UTabs
      v-model="selectedTab"
      :items="tabs"
      size="xs"
      variant="link"
      :ui="{ list: 'flex-wrap', trigger: 'whitespace-nowrap px-2' }"
    >
      <template #otp>
        <div
          class="flex flex-col gap-1.5 p-2.5 rounded-xl bg-surface-base/50 dark:bg-surface-elevated/40 border border-border-subtle/50"
        >
          <div class="flex items-center justify-between text-2xs font-mono">
            <div class="flex items-center gap-1.5 text-text-muted">
              <UIcon name="i-lucide-gauge" class="w-3.5 h-3.5 text-text-dim" />
              <span>Puntualidad</span>
            </div>
            <div class="flex items-center gap-2">
              <span
                :class="['font-mono tabular-nums font-bold text-xs', estiloOtp.texto]"
              >
                {{ resultado.otp15 === null ? estiloOtp.etiqueta : formatearPorcentaje(resultado.otp15) }}
              </span>
            </div>
          </div>

          <!-- Barra de confiabilidad visual con UProgress nativo -->
          <UProgress
            v-if="resultado.otp15 !== null"
            :model-value="resultado.otp15"
            size="xs"
            :color="estiloOtp.color"
            class="w-full"
          />
          <dl v-if="resultado.otp15 !== null || resultado.tasaCancelacion !== null" class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-text-muted" data-testid="metricas-tramo">
            <dt>Cancelación</dt>
            <dd class="text-right text-text-main tabular-nums">{{ resumenCancelacion(resultado.tasaCancelacion) }}</dd>
            <dt>Demora promedio</dt>
            <dd class="text-right text-text-main tabular-nums">{{ textoDemora(resultado.demoraPromedioMin) }}</dd>
          </dl>
          <!-- Resumen compacto; el gráfico con ejes se abre al tocarlo (sirve con teclado y táctil). -->
          <UPopover v-if="hayTendencia" :content="{ side: 'top' }">
            <UButton
              color="neutral"
              variant="link"
              class="w-full justify-between gap-2 rounded-lg px-0 pb-0 pt-1 font-mono text-2xs font-normal text-text-dim hover:text-text-main"
              aria-label="Ver tendencia mensual"
              data-testid="tendencia-tramo"
            >
              <span>Tendencia</span>
              <span class="flex items-center gap-2">
                <SparklineOtp :puntos="delPar" :ancho="64" :alto="18" />
                <span class="tabular-nums">{{ variacion }}</span>
                <UIcon name="i-lucide-maximize-2" class="size-3" />
              </span>
            </UButton>
            <template #content>
              <div class="w-80 max-w-[90vw] p-3">
                <p class="mb-1 text-xs font-semibold text-text-main">Puntualidad por mes</p>
                <GraficoTendencia :puntos="delPar" />
              </div>
            </template>
          </UPopover>
          <RouteMetricDetails v-if="route.puntualidad.periodo" :puntualidad="route.puntualidad" />
        </div>
      </template>
      <template #actividad>
        <RouteActividad v-if="context?.actividad" :actividad="context.actividad" />
      </template>
      <template #indicadores>
        <RoutePuntualidadAeropuertos :indicadores="context?.indicadores ?? []" />
      </template>
    </UTabs>

    <!-- 4. Aerolíneas que operan en la ruta -->
    <div class="flex flex-col gap-1.5 border-t border-border-subtle/60 pt-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="inline-flex items-center gap-1 font-mono text-3xs uppercase tracking-wider text-text-dim">
          Aerolíneas que operan en la ruta ({{ route.aerolineas.length }})
        </span>
        <UButton
          v-if="filtro.aerolineaId" size="xs" color="neutral" variant="ghost" icon="i-lucide-x"
          label="Todas" aria-label="Quitar filtro de aerolínea" @click="filtro.aerolineaId = ''" />
      </div>

      <RouteAirlineRow
        v-for="aerolinea in aerolineasVisibles"
        :key="aerolinea.codigoAerolinea"
        :aerolinea="aerolinea"
        :seleccionable="idPorIata.has(aerolinea.codigoAerolinea)"
        :seleccionada="idPorIata.get(aerolinea.codigoAerolinea) === filtro.aerolineaId"
        :tendencia="serie(aerolinea.codigoAerolinea)"
        @elegir="elegirAerolinea(aerolinea.codigoAerolinea)"
      />
      <UButton
        v-if="ocultas" size="xs" color="neutral" variant="soft" class="justify-center"
        :icon="verTodas ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        :label="verTodas ? 'Ver menos' : `Ver ${ocultas} más`" :aria-expanded="verTodas" @click="verTodas = !verTodas" />
    </div>
  </div>
</template>
