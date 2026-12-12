import { describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));
const { useCorrespondenciasBts } = await import('../../app/features/otp/composables/useCorrespondenciasBts');

const lecturas = () => request.mock.calls.filter(([, opciones]) => !opciones?.method);

describe('useCorrespondenciasBts', () => {
  it('cambiar de tipo desde otra página lee una sola vez la primera página', async () => {
    request.mockReset().mockResolvedValue({ datos: [], total: 60 });
    const scope = effectScope();
    const bts = scope.run(() => useCorrespondenciasBts())!;
    bts.pagina.value = 3;
    await flushPromises();
    request.mockClear();
    bts.tipo.value = 'operadores';
    await nextTick();
    await flushPromises();
    expect(lecturas()).toEqual([[expect.any(String), { query: { tipo: 'operadores', estado: 'pendiente', pagina: 1, limite: 20 }, signal: expect.any(AbortSignal) }]]);
    scope.stop();
  });

  it('vincular desde otra página recarga una sola vez la primera página', async () => {
    request.mockReset().mockResolvedValue({ datos: [], total: 60 });
    const scope = effectScope();
    const bts = scope.run(() => useCorrespondenciasBts())!;
    bts.pagina.value = 2;
    await flushPromises();
    request.mockClear();
    await bts.vincular('10397', 'aeropuerto-1');
    await flushPromises();
    expect(lecturas()).toEqual([[expect.any(String), { query: { tipo: 'aeropuertos', estado: 'pendiente', pagina: 1, limite: 20 }, signal: expect.any(AbortSignal) }]]);
    scope.stop();
  });

  it('rechazar todo envía el tipo, informa cuántos y vuelve a leer los pendientes', async () => {
    request.mockReset().mockImplementation(async (_url: string, opciones?: { method?: string }) =>
      opciones?.method ? { rechazadas: 4 } : { datos: [], total: 0 });
    const scope = effectScope();
    const bts = scope.run(() => useCorrespondenciasBts())!;
    bts.tipo.value = 'operadores';
    await flushPromises();
    request.mockClear();
    expect(await bts.rechazarTodo()).toBe(4);
    await bts.cambiarRechazo('19393', false);
    expect(request).toHaveBeenCalledWith('/administracion/bts/correspondencias/rechazar-todo', { method: 'PATCH', body: { tipo: 'operadores' } });
    expect(request).toHaveBeenCalledWith('/administracion/bts/correspondencias/rechazo', { method: 'PATCH', body: { tipo: 'operadores', identificador: '19393', rechazado: false } });
    expect(lecturas()).toHaveLength(2);
    scope.stop();
  });
});
