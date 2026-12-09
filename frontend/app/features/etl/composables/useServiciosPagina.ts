import { computed, ref, type Ref } from 'vue';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { datosError } from '~/shared/services/http';
import type { ProcesoEtl, TriggerSyncOptions } from '../types/etl';
import type { MuestraDescartada } from '~/shared/types/ejecucion';
import { rutaHistorial, type AccionFuente } from '../utils/accionFuente';
import { useEtlMonitoring } from './useEtlMonitoring';
import { usePipelineCrud } from './usePipelineCrud';

/**
 * Orquesta la gestión de servicios ETL: acciones masivas y los modales de alta,
 * edición, pausa, borrado, ejecución y descartes. El asistente valida antes de emitir el
 * guardado, así que aquí no se vuelve a validar.
 */
export function useServiciosPagina() {
  const crud = usePipelineCrud();
  const { triggerSync, cargado, error, refresh, pipelines, loadSamples, iniciarCatalogo, globalMetrics } = useEtlMonitoring();
  const toast = useToast();

  const isWizardModalOpen = ref(false);
  const pipelineToEdit = ref<ProcesoEtl | null>(null);
  /** Abrir el asistente otra vez mientras se guarda impide que el guardado anterior lo cierre. */
  const apertura = useSolicitudVigente();
  let aperturaVigente = apertura.iniciar();
  const editarOperacion = ref(false);
  const procesoDescartes = ref<ProcesoEtl | null>(null);
  const muestrasDescartes = ref<MuestraDescartada[]>([]);
  async function verDescartes(proceso: ProcesoEtl) {
    muestrasDescartes.value = await loadSamples(proceso);
    procesoDescartes.value = proceso;
  }
  const ejecutando = ref(false);
  const conflictoActivo = ref<string>();
  const pipelineToDelete = ref<ProcesoEtl | null>(null);
  const eliminando = ref(false);
  const pipelineToPause = ref<ProcesoEtl | null>(null);
  /** Un modal de confirmación está abierto mientras haya un servicio elegido; cerrarlo lo descarta. */
  const abiertoCon = (elegido: Ref<ProcesoEtl | null>) => computed({
    get: () => !!elegido.value,
    set: (abierto: boolean) => { if (!abierto) elegido.value = null; },
  });
  const isDeleteModalOpen = abiertoCon(pipelineToDelete);
  const isPauseModalOpen = abiertoCon(pipelineToPause);
  const isTriggerModalOpen = ref(false);
  const pipelineForTrigger = ref<ProcesoEtl | null>(null);

  async function handleSyncAll() {
    const encolados = await crud.sincronizarTodo().catch(() => null);
    if (encolados !== null) toast.add({ title: `${encolados} catálogos en cola`, color: 'success' });
  }
  async function handlePauseAll() {
    await crud.pausarTodo().catch(() => undefined);
  }

  function abrirAsistente(proceso: ProcesoEtl | null) {
    aperturaVigente = apertura.iniciar();
    pipelineToEdit.value = proceso;
    isWizardModalOpen.value = true;
  }
  const handleOpenCreate = () => abrirAsistente(null);

  function handleOpenOperation(proceso: ProcesoEtl | null) {
    pipelineToEdit.value = proceso;
    editarOperacion.value = true;
  }

  function handleOpenEdit(proceso: ProcesoEtl) {
    if (proceso.operacion) handleOpenOperation(proceso);
    else abrirAsistente(proceso);
  }

  function handleOpenDelete(proceso: ProcesoEtl) {
    pipelineToDelete.value = proceso;
  }

  /** Reanudar es directo; pausar pide confirmación. */
  function handleToggleStatus(target: ProcesoEtl | string) {
    const proceso = typeof target === 'string' ? pipelines.value.find(p => p.id === target) : target;
    if (!proceso) return;
    if (proceso.pausado) {
      void crud.togglePipelineStatus(proceso.id);
      return;
    }
    pipelineToPause.value = proceso;
  }

  function handleConfirmPause() {
    if (pipelineToPause.value) void crud.togglePipelineStatus(pipelineToPause.value.id);
    pipelineToPause.value = null;
  }

  function handleOpenTrigger(proceso: ProcesoEtl) {
    conflictoActivo.value = undefined;
    pipelineForTrigger.value = proceso;
    isTriggerModalOpen.value = true;
  }

  async function handleSavePipeline(data: Partial<ProcesoEtl>) {
    const signal = aperturaVigente;
    if (pipelineToEdit.value) await crud.updatePipeline(pipelineToEdit.value.id, data);
    else await crud.createPipeline(data);
    if (!signal.aborted) isWizardModalOpen.value = false;
  }

  /** El modal queda abierto mientras se elimina; si falla, el aviso de useBackendRequest lo informa. */
  async function handleConfirmDelete() {
    if (!pipelineToDelete.value || eliminando.value) return;
    eliminando.value = true;
    try {
      await crud.deletePipeline(pipelineToDelete.value.id);
      pipelineToDelete.value = null;
    } catch {
      // Ya avisado por useBackendRequest; el modal sigue abierto para reintentar.
    } finally {
      eliminando.value = false;
    }
  }

  /** Un conflicto (409) trae la ejecución activa del servicio para ofrecer abrirla. */
  async function handleConfirmTrigger(options: TriggerSyncOptions) {
    if (ejecutando.value) return;
    ejecutando.value = true;
    conflictoActivo.value = undefined;
    try {
      if (pipelineForTrigger.value?.pausado) await crud.togglePipelineStatus(options.procesoId);
      await triggerSync(options);
      isTriggerModalOpen.value = false;
    } catch (error) {
      const ejecucionId = datosError(error)?.ejecucionId;
      conflictoActivo.value = typeof ejecucionId === 'string' ? ejecucionId : undefined;
    } finally {
      ejecutando.value = false;
    }
  }

  async function handleResumeAll() {
    await crud.reanudarTodo().catch(() => undefined);
  }

  const pipelineToDuplicate = ref<ProcesoEtl | null>(null);
  const isDuplicateModalOpen = abiertoCon(pipelineToDuplicate);
  function handleOpenDuplicate(id: string) {
    pipelineToDuplicate.value = pipelines.value.find(p => p.id === id) ?? null;
  }
  async function handleConfirmDuplicate() {
    const original = pipelineToDuplicate.value;
    if (!original) return;
    pipelineToDuplicate.value = null;
    // El fallo ya lo informa useBackendRequest.
    const copia = await crud.duplicatePipeline(original.id).catch(() => null);
    if (copia) toast.add({ title: `Se creó «${original.nombre} (Copia)»`, color: 'success' });
  }

  function alElegir(accion: AccionFuente, proceso: ProcesoEtl) {
    const acciones: Record<AccionFuente, () => unknown> = {
      cargar: () => handleOpenTrigger(proceso),
      descartes: () => verDescartes(proceso),
      historial: () => navigateTo(rutaHistorial(proceso)),
      avance: () => navigateTo(rutaHistorial(proceso)),
      editar: () => handleOpenEdit(proceso),
      duplicar: () => handleOpenDuplicate(proceso.id),
      alternar: () => handleToggleStatus(proceso),
      eliminar: () => handleOpenDelete(proceso),
    };
    void acciones[accion]();
  }

  return {
    pipelines, iniciarCatalogo, globalMetrics, alElegir, procesoDescartes, muestrasDescartes,
    serviceStats: crud.serviceStats,
    catalogosPausados: crud.catalogosPausados,
    handleResumeAll, pipelineToDuplicate, isDuplicateModalOpen, handleOpenDuplicate, handleConfirmDuplicate,
    isWizardModalOpen, pipelineToEdit, editarOperacion, ejecutando, conflictoActivo,
    isDeleteModalOpen, pipelineToDelete, eliminando, isPauseModalOpen, pipelineToPause, isTriggerModalOpen, pipelineForTrigger,
    handleSyncAll, handlePauseAll, handleOpenCreate, handleOpenOperation, handleOpenEdit, handleOpenDelete,
    handleToggleStatus, handleConfirmPause, handleOpenTrigger, handleSavePipeline, handleConfirmDelete, handleConfirmTrigger,
    /** Sin la primera respuesta no se puede decir «ninguna coincide»: la página distingue cargando y error. */
    cargado, errorCarga: error, reintentarCarga: refresh,
  };
}
