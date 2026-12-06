<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TabsItem } from "@nuxt/ui";
import { useRouteContext } from "../../composables/useRouteContext";
import { useTendenciaRuta } from "../../composables/useTendenciaRuta";
import SparklineOtp from "./SparklineOtp.vue";
import type { FlightRoute } from "~/shared/types/route";
import RouteMetricDetails from "./RouteMetricDetails.vue";
import { textoCancelacion, textoDemora } from "~/shared/utils/metricasTramo";
import { PRESENTACION_NIVEL } from "~/shared/utils/nivelOtp";
import { useFiltroPuntualidad } from "~/features/map/composables/useFiltroPuntualidad";

const props = defineProps<{
  route: FlightRoute;
}>();

const context = useRouteContext(() => props.route);
const { delPar, serie } = useTendenciaRuta(() => props.route);
const hayTendencia = computed(() => delPar.value.some((p) => p.otp15 !== null));
const selectedTab = ref<string | number>("otp");
const numero = new Intl.NumberFormat("es-AR");
const tabs = computed<TabsItem[]>(() => {
  const items: TabsItem[] = [{ label: "Puntualidad OTP-15", value: "otp", slot: "otp" }];
  if (context.value?.actividad) items.push({ label: "Actividad ANAC", value: "actividad", slot: "actividad" });
  if (context.value?.indicadores.length) items.push({ label: "EUROCONTROL", value: "indicadores", slot: "indicadores" });
  return items;
});
watch(tabs, (items) => {
  if (!items.some(item => item.value === selectedTab.value)) selectedTab.value = "otp";
});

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
          {{ route.distanciaKm.toLocaleString() }} km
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
              <span>Puntualidad OTP-15</span>
            </div>
            <div class="flex items-center gap-2">
              <span
                :class="['font-mono tabular-nums font-bold text-xs', estiloOtp.texto]"
              >
                {{ resultado.otp15 === null ? estiloOtp.etiqueta : `${resultado.otp15.toFixed(1)}%` }}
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
            <dd class="text-right text-text-main tabular-nums">{{ textoCancelacion(resultado.tasaCancelacion) }}</dd>
            <dt>Demora promedio</dt>
            <dd class="text-right text-text-main tabular-nums">{{ textoDemora(resultado.demoraPromedioMin) }}</dd>
          </dl>
          <div v-if="hayTendencia" class="flex items-center justify-between gap-2 pt-1" data-testid="tendencia-tramo">
            <span class="text-2xs font-mono text-text-dim">Tendencia 12 meses</span>
            <SparklineOtp :puntos="delPar" />
          </div>
          <RouteMetricDetails v-if="route.puntualidad.periodo" :puntualidad="route.puntualidad" />
        </div>
      </template>
      <template #actividad>
        <dl v-if="context?.actividad" class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-text-muted">
          <dt>Período</dt>
          <dd class="text-text-main tabular-nums">{{ context.periodo }}</dd>
          <dt>Despegues del tramo</dt>
          <dd class="text-text-main tabular-nums">{{ numero.format(context.actividad.despegues) }}</dd>
        </dl>
      </template>
      <template #indicadores>
        <p class="mb-1.5 text-xs font-semibold text-text-main">Puntualidad de llegada por aeropuerto</p>
        <dl class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-xs text-text-muted">
          <template v-for="indicador in context?.indicadores" :key="`${indicador.aeropuerto}/${indicador.desde}/${indicador.hasta}`">
            <dt>{{ indicador.aeropuerto }} · {{ indicador.desde }} al {{ indicador.hasta }}</dt>
            <dd class="text-text-main tabular-nums">{{ numero.format(indicador.puntualidadLlegada) }} %</dd>
          </template>
        </dl>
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
