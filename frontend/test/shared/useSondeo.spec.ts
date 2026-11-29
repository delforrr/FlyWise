import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { useSondeo } from '../../app/shared/composables/useSondeo';

function crear(consultar: (signal: AbortSignal) => Promise<boolean>, intervalo: number | (() => number) = 1000) {
  const scope = effectScope();
  const sondeo = scope.run(() => useSondeo(consultar, intervalo))!;
  return { sondeo, scope };
}

afterEach(() => vi.useRealTimers());

describe('useSondeo', () => {
  it('reprograma mientras la consulta pide seguir y se detiene cuando no', async () => {
    vi.useFakeTimers();
    let restantes = 2;
    const consultar = vi.fn(async () => --restantes > 0);
    const { sondeo, scope } = crear(consultar);
    await sondeo.ejecutar();
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(consultar).toHaveBeenCalledTimes(2);
    scope.stop();
  });

  it('no superpone consultas y una pedida manualmente adelanta la programada', async () => {
    vi.useFakeTimers();
    let terminar!: () => void;
    const consultar = vi.fn(() => new Promise<boolean>(resolve => { terminar = () => resolve(true); }));
    const { sondeo, scope } = crear(consultar);
    const primera = sondeo.ejecutar();
    void sondeo.ejecutar();
    expect(consultar).toHaveBeenCalledOnce();
    expect(sondeo.consultando.value).toBe(true);
    terminar();
    await primera;
    void sondeo.ejecutar();
    expect(consultar).toHaveBeenCalledTimes(2);
    terminar();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(consultar).toHaveBeenCalledTimes(3);
    scope.stop();
  });

  it('lee el intervalo vigente y no reprograma con 0', async () => {
    vi.useFakeTimers();
    const intervalo = ref(0);
    const consultar = vi.fn(async () => true);
    const { sondeo, scope } = crear(consultar, () => intervalo.value);
    await sondeo.ejecutar();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(consultar).toHaveBeenCalledOnce();
    scope.stop();
  });

  it('al cerrar el scope cancela la consulta en vuelo y no programa más', async () => {
    vi.useFakeTimers();
    const consultar = vi.fn(async () => true);
    const { sondeo, scope } = crear(consultar);
    await sondeo.ejecutar();
    scope.stop();
    expect(sondeo.signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    await sondeo.ejecutar();
    expect(consultar).toHaveBeenCalledOnce();
  });
});
