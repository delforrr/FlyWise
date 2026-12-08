<script setup lang="ts">
import { computed } from 'vue';
import { useServicioOperaciones } from '../composables/useServicioOperaciones';
import type { ProcesoEtl } from '../types/etl';
import type { ProveedorOperaciones } from '~/shared/types/ejecucion';
import type { ValorServicio } from '~/shared/types/configuracionServicio';
import type { TramoOag } from './proveedores/ParametrosOag.vue';
import { PROVEEDORES_OPERACIONES } from '../utils/proveedoresServicio';
import ConfiguracionServicioModal from '~/shared/components/servicio/ConfiguracionServicioModal.vue';

/** Alta y edición de un servicio de operaciones (OAG o BTS) con el asistente común de configuración. */
const props = defineProps<{ servicio: ProcesoEtl | null }>();
const emit = defineEmits<{ close: [] }>();
const { guardar: guardarServicio, refresh } = useServicioOperaciones();

const valorInicial = computed<ValorServicio | null>(() => {
  const { servicio } = props;
  if (!servicio) return null;
  const operacion = servicio.operacion;
  const proveedor = operacion?.proveedor ?? 'OAG';
  let siguiente = 0;
  const tramos = (operacion?.tramos ?? [{ origenId: operacion?.origenId, destinoId: operacion?.destinoId }])
    .map((tramo): TramoOag => ({ ...tramo, id: siguiente++ }));
  return {
    proveedor,
    nombre: servicio.nombre,
    parametros: { periodo: operacion?.periodo ?? '', ...(proveedor === 'OAG' && { tramos }) },
    expresionCron: servicio.configuracionProgramacion?.expresionCron ?? '',
    zonaHoraria: servicio.configuracionProgramacion?.zonaHoraria ?? 'UTC',
    pausado: servicio.pausado ?? true,
  };
});

async function guardar({ proveedor, nombre, parametros, expresionCron, zonaHoraria, pausado }: ValorServicio) {
  const { periodo, tramos } = parametros as { periodo: string; tramos?: TramoOag[] };
  await guardarServicio({
    nombre,
    pausado,
    proveedor: proveedor as ProveedorOperaciones,
    periodo,
    expresionCron,
    zonaHoraria,
    ...(proveedor === 'OAG' && tramos && {
      tramos: tramos.map(({ origenId, destinoId }) => ({ origenId, destinoId })),
    }),
  }, props.servicio?.id);
  await refresh();
}
</script>

<template>
  <ConfiguracionServicioModal
    :proveedores="PROVEEDORES_OPERACIONES"
    :servicio="valorInicial"
    :fijar-proveedor="servicio?.esSistema"
    :guardar="guardar"
    @close="emit('close')"
  />
</template>
