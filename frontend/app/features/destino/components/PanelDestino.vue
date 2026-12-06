<script setup lang="ts">
import { ref, watch } from "vue";
import { useDestino } from "../composables/useDestino";
import type { ListadoTuristico, NivelAviso } from "../types/destino";

const props = defineProps<{ iata: string }>();
const abierto = ref(false);
const { informacion, estado, cargar, reiniciar } = useDestino();

watch(() => props.iata, () => {
  reiniciar();
  if (abierto.value) void cargar(props.iata);
});
watch(abierto, (valor) => {
  if (valor) void cargar(props.iata);
});

const COLOR_AVISO: Record<NivelAviso, "success" | "warning" | "error"> = { 0: "success", 1: "warning", 2: "error", 3: "error" };
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });
const secciones = (ver: ListadoTuristico[], hacer: ListadoTuristico[]) =>
  [{ titulo: "Qué ver", items: ver }, { titulo: "Qué hacer", items: hacer }].filter((s) => s.items.length);
</script>

<template>
  <UCollapsible v-model:open="abierto" class="rounded-xl border border-border-subtle/60 bg-surface-base/50" data-testid="panel-destino">
    <UButton
      color="neutral" variant="ghost" block class="justify-between px-3 py-2"
      :trailing-icon="abierto ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      :aria-label="`Información del destino ${iata}`"
    >
      <span class="flex items-center gap-2 text-sm font-semibold text-text-main">
        <UIcon name="i-lucide-map-pin" class="size-4 text-primary" aria-hidden="true" />
        Destino · {{ iata }}
      </span>
    </UButton>

    <template #content>
      <div class="flex flex-col gap-3 px-3 pb-3 text-xs">
        <p v-if="estado === 'pending'" role="status" class="flex items-center gap-2 text-text-muted">
          <UIcon name="i-lucide-loader-circle" class="size-4 motion-safe:animate-spin text-primary" aria-hidden="true" />
          Buscando información del destino…
        </p>
        <div v-else-if="estado === 'error'" role="alert" class="flex items-center justify-between gap-2 text-error">
          <span>No se pudo consultar la información del destino.</span>
          <UButton size="xs" color="neutral" variant="soft" label="Reintentar" @click="cargar(iata)" />
        </div>
        <template v-else-if="informacion">
          <!-- Aviso de viaje del país -->
          <UAlert
            v-if="informacion.aviso"
            :color="COLOR_AVISO[informacion.aviso.nivel]" variant="subtle" icon="i-lucide-shield-alert"
            :title="`Aviso de viaje · ${informacion.aeropuerto.pais}: ${informacion.aviso.resumen}`"
            data-testid="aviso-viaje"
          >
            <template #description>
              <span v-if="informacion.aviso.avisosRegionales">Hay avisos para algunas regiones del país. </span>
              Fuente: {{ informacion.aviso.fuente }}<template v-if="informacion.aviso.publicado">, actualizado el {{ fecha.format(new Date(informacion.aviso.publicado)) }}</template>.
              <a :href="informacion.aviso.url" target="_blank" rel="noopener noreferrer" class="underline">Ver aviso completo</a>
            </template>
          </UAlert>
          <p v-else-if="informacion.errores.includes('aviso')" class="text-text-muted">El aviso de viaje no está disponible en este momento.</p>
          <p v-else class="text-text-muted">No hay aviso de viaje publicado para {{ informacion.aeropuerto.pais }}.</p>

          <!-- Guía de Wikivoyage -->
          <template v-if="informacion.guia">
            <section v-for="seccion in secciones(informacion.guia.ver, informacion.guia.hacer)" :key="seccion.titulo" class="flex flex-col gap-1.5">
              <h3 class="text-sm font-semibold text-text-main">{{ seccion.titulo }}</h3>
              <ul class="flex flex-col gap-1.5">
                <li v-for="item in seccion.items" :key="item.nombre" class="rounded-lg border border-border-subtle/40 bg-surface-base/60 px-2.5 py-1.5">
                  <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer" class="font-semibold text-primary underline-offset-2 hover:underline">{{ item.nombre }}</a>
                  <span v-else class="font-semibold text-text-main">{{ item.nombre }}</span>
                  <p v-if="item.descripcion" class="mt-0.5 text-text-muted">{{ item.descripcion }}</p>
                </li>
              </ul>
            </section>
            <p class="text-3xs text-text-dim">
              Fuente: <a :href="informacion.guia.url" target="_blank" rel="noopener noreferrer" class="underline">Wikivoyage · {{ informacion.guia.titulo }}</a>
              ({{ informacion.guia.licencia }}){{ informacion.guia.idioma === 'en' ? " · en inglés, no hay guía en español" : "" }}.
            </p>
          </template>
          <p v-else-if="informacion.errores.includes('guia')" class="text-text-muted">La guía del destino no está disponible en este momento.</p>
          <p v-else class="text-text-muted">No encontramos una guía de viaje para {{ informacion.aeropuerto.ciudad ?? informacion.aeropuerto.nombre }}.</p>
        </template>
      </div>
    </template>
  </UCollapsible>
</template>
