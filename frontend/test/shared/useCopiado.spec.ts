import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCopiado } from '../../app/shared/composables/useCopiado';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('useCopiado', () => {
  it('copia, marca el elemento copiado y quita la marca después del aviso', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const { copiado, copiar } = useCopiado();
    await copiar('https://example.com', 'fila-1');
    expect(writeText).toHaveBeenCalledWith('https://example.com');
    expect(copiado.value).toBe('fila-1');
    await copiar('otro', 'fila-2');
    vi.advanceTimersByTime(1799);
    expect(copiado.value).toBe('fila-2');
    vi.advanceTimersByTime(1);
    expect(copiado.value).toBeNull();
  });

  it('sin API de portapapeles no marca nada', async () => {
    vi.stubGlobal('navigator', {});
    const { copiado, copiar } = useCopiado();
    await copiar('texto', 'fila');
    expect(copiado.value).toBeNull();
  });
});
