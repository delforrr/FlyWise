<script setup lang="ts">
// Se monta solo en el cliente (ver app.vue): el estado de conexión no existe en el servidor.
const { enLinea, hayActualizacion, actualizar, descartarActualizacion } = useEstadoPwa();
</script>

<template>
  <div class="fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none">
    <UAlert
      v-if="!enLinea"
      class="max-w-md pointer-events-auto"
      color="warning"
      variant="subtle"
      icon="i-lucide-wifi-off"
      title="Sin conexión"
      description="FlyWise necesita Internet para consultar rutas y métricas. Los datos se actualizarán al reconectar."
      role="status"
    />
    <UAlert
      v-if="hayActualizacion"
      class="max-w-md pointer-events-auto"
      color="info"
      variant="subtle"
      icon="i-lucide-refresh-cw"
      title="Hay una versión nueva de FlyWise"
      :actions="[
        { label: 'Actualizar', color: 'info', onClick: actualizar },
        { label: 'Más tarde', color: 'neutral', variant: 'ghost', onClick: descartarActualizacion },
      ]"
    />
  </div>
</template>
