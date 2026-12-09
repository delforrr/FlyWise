<script setup lang="ts">
import { computed } from "vue";
import type { ProcesoEtl } from "../types/etl";
import { accionPrincipal, type AccionFuente } from "../utils/accionFuente";

const props = defineProps<{ proceso: ProcesoEtl }>();
const emit = defineEmits<{ accion: [tipo: AccionFuente, proceso: ProcesoEtl] }>();
const principal = computed(() => accionPrincipal(props.proceso));

const menu = computed(() => {
  const p = props.proceso;
  const item = (tipo: AccionFuente, label: string, icon: string) => ({ label, icon, onSelect: () => emit("accion", tipo, p) });
  return [
    [
      item("detalle", "Ver detalle", "i-lucide-eye"),
      item("historial", "Historial", "i-lucide-history"),
      ...(p.filasDescartadas > 0 && principal.value.tipo !== "descartes" ? [item("descartes", "Ver descartes", "i-lucide-file-text")] : []),
      ...(p.estado === "advertencia" ? [item("cargar", p.operacion ? "Cargar mes" : "Cargar de nuevo", "i-lucide-play")] : []),
    ],
    [
      item("editar", "Configurar", "i-lucide-pencil"),
      ...(p.operacion ? [] : [item("duplicar", "Duplicar", "i-lucide-copy")]),
      item("alternar", p.pausado ? "Reanudar" : "Pausar", p.pausado ? "i-lucide-play-circle" : "i-lucide-pause"),
      // Las fuentes incluidas no se pueden eliminar.
      ...(p.esSistema ? [] : [{ ...item("eliminar", "Eliminar", "i-lucide-trash-2"), color: "error" as const }]),
    ],
  ];
});
</script>

<template>
  <div class="flex items-center justify-end gap-1 whitespace-nowrap">
    <UButton
      size="xs" color="neutral" variant="outline"
      :icon="principal.icono" :disabled="principal.deshabilitada"
      :aria-label="`${principal.etiqueta}: ${proceso.nombre}`"
      @click="emit('accion', principal.tipo, proceso)">{{ principal.etiqueta }}</UButton>
    <UDropdownMenu :items="menu" :content="{ align: 'end' }">
      <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="`Más acciones de ${proceso.nombre}`" />
    </UDropdownMenu>
  </div>
</template>
