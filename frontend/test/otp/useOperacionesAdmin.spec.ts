import { expect, it, vi } from 'vitest';
import { useOperacionesAdmin } from '~/features/otp/composables/useOperacionesAdmin';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

it('sin mes pedido abre el último publicado, no el mes en curso', async () => {
  request.mockImplementation(async (path: string) => path.endsWith('/cobertura')
    ? [{ periodo: '2026-07' }, { periodo: '2026-09' }, { periodo: '2026-08' }]
    : { datos: [], total: 0 });
  const operaciones = useOperacionesAdmin();
  await operaciones.iniciar();
  expect(operaciones.filtros.periodo).toBe('2026-09');
});

it('respeta el mes pedido en la URL', async () => {
  request.mockResolvedValue({ datos: [], total: 0 });
  const operaciones = useOperacionesAdmin('2026-03');
  await operaciones.iniciar();
  expect(operaciones.filtros.periodo).toBe('2026-03');
});
