import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorFlujo } from '../../app/features/etl/services/monitoreoService';

const conectar = vi.hoisted(() => vi.fn());
vi.mock('../../app/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: conectar,
}));
vi.mock('../../app/features/auth/composables/useAuth', () => ({
  useAuth: () => ({ authenticatedRequest: (accion: (token: string | null) => Promise<unknown>) => accion('jwt') }),
}));

const { useMonitoreoEnVivo, ESPERA_INICIAL_MS } = await import('../../app/features/etl/composables/useMonitoreoEnVivo');

describe('useMonitoreoEnVivo', () => {
  beforeEach(() => { vi.useFakeTimers(); conectar.mockReset(); });
  afterEach(() => vi.useRealTimers());

  it('publica la última instantánea y marca la conexión', async () => {
    const instantanea = { generadoEn: 'x', colas: [], ejecuciones: [] };
    conectar.mockImplementationOnce(async ({ alRecibir }) => { alRecibir(instantanea); await new Promise(() => {}); });
    const vivo = useMonitoreoEnVivo();
    vivo.iniciar();
    await vi.advanceTimersByTimeAsync(0);
    expect(vivo.instantanea.value).toEqual(instantanea);
    expect(vivo.conectado.value).toBe(true);
    vivo.detener();
  });

  it('se reconecta con retroceso exponencial tras fallar', async () => {
    conectar.mockRejectedValue(new ErrorFlujo(503));
    const vivo = useMonitoreoEnVivo();
    vivo.iniciar();
    await vi.advanceTimersByTimeAsync(0);
    expect(conectar).toHaveBeenCalledTimes(1);
    expect(vivo.error.value).toContain('Reintentando');
    await vi.advanceTimersByTimeAsync(ESPERA_INICIAL_MS);
    expect(conectar).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(ESPERA_INICIAL_MS); // la segunda espera ya es el doble
    expect(conectar).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(ESPERA_INICIAL_MS);
    expect(conectar).toHaveBeenCalledTimes(3);
    vivo.detener();
  });

  it('al detener aborta el stream y no reintenta', async () => {
    let señal!: AbortSignal;
    conectar.mockImplementation(async ({ signal }) => { señal = signal; throw new Error('red'); });
    const vivo = useMonitoreoEnVivo();
    vivo.iniciar();
    await vi.advanceTimersByTimeAsync(0);
    vivo.detener();
    expect(señal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(60000);
    expect(conectar).toHaveBeenCalledTimes(1);
  });
});
