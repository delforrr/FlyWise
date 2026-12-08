import { ref, computed } from 'vue';
import { pipelineSchema } from '../schemas/pipelineSchemas';
import { useEtlData } from './useEtlData';
import { ORDEN_CARGA, pasosPausados } from '../utils/ordenCarga';
import { tieneProblema } from '../utils/estadoEtl';
import type { ProcesoEtl, PipelineConnectionConfig, TargetEntity } from '../types/etl';
export interface PipelineValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export function validatePipeline(data: Partial<ProcesoEtl>): PipelineValidationResult {
  const result = pipelineSchema.safeParse(data);
  if (result.success) {
    return {
      isValid: true,
      errors: {},
    };
  }

  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : 'general';
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }

  return {
    isValid: false,
    errors,
  };
}

function pipelinePayload(data: Partial<ProcesoEtl>) {
  const { nombre, descripcion, entidadDestino, conexion, mapeoEsquema, configuracionProgramacion, pausado } = data;
  return { nombre, descripcion, entidadDestino, conexion, mapeoEsquema, configuracionProgramacion: configuracionProgramacion && {
    expresionCron: configuracionProgramacion.expresionCron, zonaHoraria: configuracionProgramacion.zonaHoraria,
    tamanoLote: configuracionProgramacion.tamanoLote,
    tiempoLimiteSegundos: configuracionProgramacion.tiempoLimiteSegundos, maximoReintentos: configuracionProgramacion.maximoReintentos,
  }, ...(pausado === undefined ? {} : { pausado }) };
}
export function usePipelineCrud() {
  const { pipelines, refresh, servicio } = useEtlData();
  const isTestingEndpoint = ref(false);
  const selectedEntityFilter = ref<'all' | TargetEntity>('all');
  const selectedSourceTypeFilter = ref<'all' | 'system' | 'custom'>('all');
  const searchQuery = ref('');
  const filteredServices = computed(() => pipelines.value.filter(p =>
    (selectedEntityFilter.value === 'all' || p.entidadDestino === selectedEntityFilter.value) &&
    (selectedSourceTypeFilter.value === 'all' || Boolean(p.esSistema) === (selectedSourceTypeFilter.value === 'system')) &&
    `${p.nombre} ${p.proveedor ?? ''} ${p.descripcion} ${p.conexion?.urlEndpoint ?? ''}`.toLowerCase().includes(searchQuery.value.trim().toLowerCase())
  ));
  const serviceStats = computed(() => ({
    total: pipelines.value.length, systemCount: pipelines.value.filter(p => p.esSistema).length,
    customCount: pipelines.value.filter(p => !p.esSistema).length,
    activeCount: pipelines.value.filter(p => !p.pausado).length,
    pausedCount: pipelines.value.filter(p => p.pausado).length,
    problemCount: pipelines.value.filter(tieneProblema).length,
  }));
  const catalogosPausados = computed(() => pasosPausados(pipelines.value));
  function loadPipeline(id: string, signal: AbortSignal) {
    return servicio.detalle(id, signal);
  }
  async function testEndpoint(conexion: PipelineConnectionConfig) {
    isTestingEndpoint.value = true;
    try {
      return await servicio.probarConexion(conexion);
    }
    finally { isTestingEndpoint.value = false; }
  }
  async function createPipeline(data: Partial<ProcesoEtl>) {
    const validation = validatePipeline(data);
    if (!validation.isValid) throw new Error(Object.values(validation.errors)[0]);
    const created = await servicio.crear(pipelinePayload(data));
    await refresh(); return created;
  }
  async function updatePipeline(id: string, patch: Partial<ProcesoEtl>) {
    const current = pipelines.value.find(p => p.id === id);
    if (!current) return false;
    await servicio.actualizar(id, pipelinePayload(patch));
    await refresh(); return true;
  }
  async function deletePipeline(id: string) {
    await servicio.eliminar(id); await refresh(); return true;
  }
  async function duplicatePipeline(id: string) {
    const fuente = pipelines.value.find(p => p.id === id);
    return fuente ? createPipeline({ ...fuente, nombre: `${fuente.nombre} (Copia)` }) : null;
  }
  async function togglePipelineStatus(id: string) {
    const fuente = pipelines.value.find(p => p.id === id);
    if (fuente) await updatePipeline(id, { pausado: !fuente.pausado });
  }
  /**
   * Encola los catálogos activos en orden de dependencias. Las operaciones se cargan desde su servicio
   * y los servicios de archivo, al subir el archivo.
   */
  async function sincronizarTodo() {
    const orden: readonly string[] = ORDEN_CARGA;
    const catalogos = pipelines.value
      .filter(p => !p.pausado && p.conexion?.tipoFuente !== 'archivo' && orden.includes(p.entidadDestino ?? ''))
      .sort((a, b) => orden.indexOf(a.entidadDestino ?? '') - orden.indexOf(b.entidadDestino ?? ''));
    for (const p of catalogos) await servicio.ejecutar(p.id);
    await refresh();
    return catalogos.length;
  }
  /** Pausa la programación de todos los servicios activos; lo que ya está en curso termina. */
  async function pausarTodo() {
    for (const p of pipelines.value.filter(p => !p.pausado))
      await servicio.actualizar(p.id, { pausado: true });
    await refresh();
  }
  /** Reanuda la programación de todos los servicios pausados. */
  async function reanudarTodo() {
    for (const p of pipelines.value.filter(p => p.pausado))
      await servicio.actualizar(p.id, { pausado: false });
    await refresh();
  }
  return { reanudarTodo, pipelines, filteredServices, serviceStats, catalogosPausados, selectedEntityFilter, selectedSourceTypeFilter, searchQuery,
    validatePipeline, isTestingEndpoint, loadPipeline, testEndpoint, createPipeline, updatePipeline, deletePipeline, duplicatePipeline, togglePipelineStatus, sincronizarTodo, pausarTodo };
}
