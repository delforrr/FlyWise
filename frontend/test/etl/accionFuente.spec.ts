import { expect, it } from 'vitest';
import { accionPrincipal } from '~/features/etl/utils/accionFuente';
import type { ProcesoEtl } from '~/features/etl/types/etl';

const proceso = (cambios: Partial<ProcesoEtl>) => ({ estado: 'success', ...cambios }) as ProcesoEtl;

it.each([
  [{ estado: 'error' as const }, 'cargar', 'Reintentar'],
  [{ estado: 'advertencia' as const }, 'descartes', 'Ver descartes'],
  [{ operacion: { proveedor: 'BTS' as const } }, 'cargar', 'Cargar mes'],
  [{ conexion: { tipoFuente: 'archivo' as const, formatoDatos: 'csv' as const } }, 'cargar', 'Subir archivo'],
  [{}, 'cargar', 'Cargar'],
])('la acción visible resuelve el estado de la fuente (%o)', (cambios, tipo, etiqueta) => {
  expect(accionPrincipal(proceso(cambios))).toMatchObject({ tipo, etiqueta });
});

it('no deja lanzar otra carga mientras hay una en curso', () => {
  expect(accionPrincipal(proceso({ estado: 'running' })).deshabilitada).toBe(true);
});
