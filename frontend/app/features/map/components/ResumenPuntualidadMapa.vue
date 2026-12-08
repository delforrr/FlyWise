<script setup lang="ts">
import { RIESGO_SIN_FILTRO, useFiltroPuntualidad } from "../composables/useFiltroPuntualidad";
import { GRUPOS_NIVEL, PRESENTACION_NIVEL, resumirNiveles, type GrupoNivel } from "~/shared/utils/nivelOtp";
import { nombreMes } from "~/shared/utils/mesObservado";
import type { FlightRoute } from "~/shared/types/route";

/**
 * Resumen de la vista global: qué mes se observa y cuántas conexiones caen en cada nivel.
 * Solo cuenta lo que clasificó el backend; nunca muestra estados de ingesta de datos.
 */
const props = defineProps<{ rutas: FlightRoute[]; cargando: boolean; error: string | null }>();
const emit = defineEmits<{ "cambiar-filtros": []; reintentar: [] }>();

const { filtro, periodoVigente, opciones } = useFiltroPuntualidad();
const detalleAbierto = ref(false);
/** En SSR todavía no hubo lectura: se muestra la carga, no un vacío engañoso. */
const montado = ref(false);
onMounted(() => { montado.value = true; });
const esperando = computed(() => props.cargando || !montado.value);

const resumen = computed(() => resumirNiveles(props.rutas.map((ruta) => ruta.puntualidad.resultado.nivel)));
const total = computed(() => props.rutas.length);
const aeropuertos = computed(() => new Set(props.rutas.flatMap((ruta) => [ruta.origen.id, ruta.destino.id])).size);
const segmentos = computed(() =>
  GRUPOS_NIVEL.filter((nivel) => resumen.value[nivel] > 0).map((nivel) => ({
    nivel,
    ancho: `${(100 * resumen.value[nivel]) / total.value}%`,
    color: `rgb(${PRESENTACION_NIVEL[nivel].rgb.join(" ")})`,
  })),
);

/** El título nombra el mes que resolvió la última lectura, que es el de los datos a la vista. */
const mes = computed(() => periodoVigente.value);
const titulo = computed(() => {
  if (mes.value) return nombreMes(mes.value);
  return esperando.value && !total.value ? "Puntualidad del mes" : "Sin puntualidad publicada";
});
const fechaElegida = computed(() => filtro.value.fecha);
const ultimoPublicado = computed(() => opciones.value?.periodoInicial ?? null);
/** La lectura a la vista corresponde a lo pedido; si no, sigue llegando o falló. */
const alDia = computed(() =>
  fechaElegida.value ? !props.cargando && !props.error : !opciones.value || mes.value === ultimoPublicado.value,
);
const mesViaje = computed(() => (fechaElegida.value ? nombreMes(fechaElegida.value.slice(0, 7)).toLowerCase() : ""));
const pedido = computed(() => (mesViaje.value ? `los datos de ${mesViaje.value}` : "el último mes publicado"));
const subtitulo = computed(() => {
  if (!alDia.value) return props.error ? `No se pudo cargar ${pedido.value}` : `Cargando ${pedido.value}…`;
  if (fechaElegida.value) return `Para viajar en ${mesViaje.value}`;
  if (mes.value) return "Último mes publicado";
  return esperando.value && !total.value ? "" : "Últimos doce meses cerrados";
});
/** Ninguna conexión a la vista tiene resultado (mes sin publicar o sin datos para el filtro). */
const sinResultados = computed(() => resumen.value.SIN_DATOS === total.value);
const aviso = computed(() => {
  if (!alDia.value || !sinResultados.value) return null;
  if (!mes.value) return "Todavía no hay puntualidad publicada. Las conexiones se ven en gris.";
  return `${titulo.value} no tiene puntualidad publicada para estas conexiones. Se ven en gris.`;
});
const ofrecerUltimo = computed(() => !!fechaElegida.value && !!ultimoPublicado.value && ultimoPublicado.value !== mes.value);
const riesgoActivo = computed(() => filtro.value.riesgoMaximo < RIESGO_SIN_FILTRO);

const etiquetas: Record<GrupoNivel, string> = { ALTA: "Alta", MEDIA: "Media", BAJA: "Baja", SIN_DATOS: "Sin datos" };
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
function verUltimoPublicado() {
  filtro.value.fecha = "";
}
</script>

<template>
  <section
    aria-labelledby="resumen-puntualidad-titulo"
    class="hud-panel p-4 text-sm text-text-main"
  >
    <header class="flex items-start justify-between gap-3">
      <div class="min-w-0" aria-live="polite" aria-atomic="true">
        <h2 id="resumen-puntualidad-titulo" class="font-display text-lg font-semibold leading-tight">{{ titulo }}</h2>
        <p v-if="subtitulo" class="mt-0.5 text-xs text-text-muted">{{ subtitulo }}</p>
        <p v-if="riesgoActivo" class="mt-0.5 text-xs text-text-muted">Riesgo de retraso menor a {{ filtro.riesgoMaximo }} %</p>
      </div>
      <UButton
        v-if="total"
        :icon="detalleAbierto ? 'i-lucide-chevron-down' : 'i-lucide-chevron-up'"
        color="neutral"
        variant="ghost"
        size="sm"
        class="md:hidden size-11 justify-center"
        :aria-expanded="detalleAbierto"
        aria-controls="resumen-puntualidad-detalle"
        :aria-label="detalleAbierto ? 'Ocultar detalle' : 'Ver detalle'"
        @click="detalleAbierto = !detalleAbierto"
      />
    </header>

    <div aria-live="polite" :aria-busy="cargando">
      <p v-if="esperando && !total" class="mt-3 flex items-center gap-2 text-text-muted">
        <UIcon name="i-lucide-loader-circle" class="size-4 text-primary motion-safe:animate-spin" aria-hidden="true" />
        Cargando conexiones…
      </p>

      <template v-else-if="total">
        <div
          class="mt-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full motion-safe:transition-opacity"
          :class="{ 'opacity-60': cargando }"
          data-testid="barra-niveles"
          aria-hidden="true"
        >
          <span
            v-for="segmento in segmentos"
            :key="segmento.nivel"
            class="h-full first:rounded-l-full last:rounded-r-full"
            :class="{ 'otp-sin-datos': segmento.nivel === 'SIN_DATOS' }"
            :style="{ width: segmento.ancho, backgroundColor: segmento.color }"
          />
        </div>

        <div id="resumen-puntualidad-detalle" :class="detalleAbierto ? 'block' : 'hidden md:block'">
          <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
            <div v-for="nivel in GRUPOS_NIVEL" :key="nivel" class="flex items-center justify-between gap-2">
              <dt class="flex items-center gap-2 text-text-muted">
                <span
                  class="size-2.5 shrink-0 rounded-sm"
                  :class="{ 'otp-sin-datos': nivel === 'SIN_DATOS' }"
                  :style="{ backgroundColor: `rgb(${PRESENTACION_NIVEL[nivel].rgb.join(' ')})` }"
                  aria-hidden="true"
                />
                {{ etiquetas[nivel] }}
              </dt>
              <dd class="font-semibold tabular-nums">{{ resumen[nivel] }}</dd>
            </div>
          </dl>
          <p class="mt-3 text-xs text-text-muted">
            {{ plural(total, "conexión", "conexiones") }} entre {{ plural(aeropuertos, "aeropuerto", "aeropuertos") }}
          </p>
        </div>
      </template>

      <p v-else-if="!error" class="mt-3 text-text-muted">No hay conexiones para estos filtros. Probá con otra zona.</p>

      <div v-if="aviso && !esperando && total" class="mt-3 rounded-lg bg-surface-accent/70 p-3 text-xs leading-relaxed text-text-muted">
        <p>{{ aviso }}</p>
        <UButton
          v-if="ofrecerUltimo"
          label="Ver último mes publicado"
          icon="i-lucide-history"
          color="primary"
          variant="outline"
          size="sm"
          class="mt-1"
          @click="verUltimoPublicado"
        />
      </div>
    </div>

    <div v-if="error" class="mt-3">
      <p role="alert" class="text-error">{{ error }}</p>
      <UButton label="Reintentar" icon="i-lucide-refresh-cw" color="neutral" variant="outline" class="mt-2 min-h-11" @click="emit('reintentar')" />
    </div>

    <UButton
      label="Cambiar filtros"
      icon="i-lucide-sliders-horizontal"
      color="primary"
      variant="soft"
      block
      class="mt-4 hidden min-h-11 justify-center rounded-xl font-semibold md:flex"
      aria-haspopup="dialog"
      @click="emit('cambiar-filtros')"
    />
  </section>
</template>
