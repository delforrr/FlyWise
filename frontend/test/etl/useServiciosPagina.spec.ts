import { describe, expect, it, vi } from 'vitest';
import { useServiciosPagina } from '../../app/features/etl/composables/useServiciosPagina';
import type { ProcesoEtl } from '../../app/features/etl/types/etl';

const crud = vi.hoisted(() => ({
  createPipeline: vi.fn(),
  updatePipeline: vi.fn(),
  deletePipeline: vi.fn(),
  togglePipelineStatus: vi.fn(),
}));
vi.mock('../../app/features/etl/composables/usePipelineCrud', async () => {
  const { ref } = await import('vue');
  return {
    usePipelineCrud: () => ({
      ...crud,
      filteredServices: ref([]), serviceStats: ref({}), selectedEntityFilter: ref('all'), selectedSourceTypeFilter: ref('all'),
      searchQuery: ref(''), duplicatePipeline: vi.fn(),
      sincronizarTodo: vi.fn(), pausarTodo: vi.fn(),
    }),
  };
});
vi.mock('../../app/features/etl/composables/useEtlMonitoring', () => ({ useEtlMonitoring: () => ({ triggerSync: vi.fn() }) }));
vi.stubGlobal('useToast', () => ({ add: vi.fn() }));

const proceso = { id: 'proceso-1', nombre: 'Aeropuertos', estado: 'activo' } as unknown as ProcesoEtl;

describe('useServiciosPagina', () => {
  it('guardar crea o actualiza según el servicio abierto y cierra el asistente', async () => {
    const pagina = useServiciosPagina();
    pagina.handleOpenCreate();
    await pagina.handleSavePipeline({ nombre: 'Nuevo' });
    expect(crud.createPipeline).toHaveBeenCalledWith({ nombre: 'Nuevo' });
    expect(pagina.isWizardModalOpen.value).toBe(false);

    pagina.handleOpenEdit(proceso);
    await pagina.handleSavePipeline({ nombre: 'Editado' });
    expect(crud.updatePipeline).toHaveBeenCalledWith('proceso-1', { nombre: 'Editado' });
    expect(pagina.isWizardModalOpen.value).toBe(false);
  });

  it('un guardado anterior no cierra el asistente reabierto mientras tanto', async () => {
    const pagina = useServiciosPagina();
    let terminar!: () => void;
    crud.createPipeline.mockImplementationOnce(() => new Promise<void>(resolve => { terminar = resolve; }));
    pagina.handleOpenCreate();
    const guardado = pagina.handleSavePipeline({ nombre: 'Primero' });
    pagina.handleOpenCreate();
    terminar();
    await guardado;
    expect(pagina.isWizardModalOpen.value).toBe(true);
  });

  it('eliminar deja el modal abierto mientras se borra y lo cierra solo si se pudo', async () => {
    const pagina = useServiciosPagina();
    crud.deletePipeline.mockRejectedValueOnce(new Error('500'));
    pagina.handleOpenDelete(proceso);
    expect(pagina.isDeleteModalOpen.value).toBe(true);
    await pagina.handleConfirmDelete();
    expect(pagina.isDeleteModalOpen.value).toBe(true);
    expect(pagina.eliminando.value).toBe(false);
    crud.deletePipeline.mockResolvedValueOnce(true);
    await pagina.handleConfirmDelete();
    expect(crud.deletePipeline).toHaveBeenLastCalledWith('proceso-1');
    expect(pagina.isDeleteModalOpen.value).toBe(false);
  });

  it('pausar pide confirmación y reanudar no', () => {
    const pagina = useServiciosPagina();
    pagina.handleToggleStatus({ ...proceso, estado: 'pausado' } as ProcesoEtl);
    expect(crud.togglePipelineStatus).toHaveBeenCalledOnce();
    expect(pagina.isPauseModalOpen.value).toBe(false);
    pagina.handleToggleStatus(proceso);
    expect(pagina.isPauseModalOpen.value).toBe(true);
    pagina.handleConfirmPause();
    expect(crud.togglePipelineStatus).toHaveBeenCalledTimes(2);
    expect(pagina.isPauseModalOpen.value).toBe(false);
  });
});
