import { describe, expect, it } from 'vitest';
import { accionPrincipal, resolverFuente, rutaFuente, rutaHistorial } from '~/features/etl/utils/accionFuente';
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

it('una carga que espera la cuota ofrece verla, no lanzar otra', () => {
  expect(accionPrincipal(proceso({ estado: 'espera' }))).toMatchObject({ tipo: 'avance', etiqueta: 'Ver espera' });
});

it('con una carga en curso ofrece ver su avance, no lanzar otra', () => {
  expect(accionPrincipal(proceso({ estado: 'running' }))).toMatchObject({ tipo: 'avance', etiqueta: 'Ver avance' });
});

describe('rutas de una fuente', () => {
  const catalogo = { id: '00000000-0000-4000-8000-000000000011', slug: 'ourairports-aeropuertos' };
  const oag = { id: '00000000-0000-4000-8000-000000000020', slug: 'oag', operacion: { proveedor: 'OAG' as const } };
  const btsPropio = { id: '00000000-0000-4000-8000-0000000000aa', slug: 'bts-2', operacion: { proveedor: 'BTS' as const } };

  it('usan el slug, o la página del proveedor para BTS y OAG', () => {
    expect(rutaFuente(catalogo)).toBe('/admin/fuentes/ourairports-aeropuertos');
    expect(rutaFuente(btsPropio)).toBe('/admin/fuentes/bts');
    expect(rutaFuente({ slug: 'anac-brasil', operacion: { proveedor: 'ANAC_BRASIL' } } as ProcesoEtl)).toBe('/admin/fuentes/anac-brasil');
    expect(rutaHistorial(catalogo)).toBe('/admin/fuentes/ourairports-aeropuertos#historial');
    expect(rutaHistorial(oag)).toBe('/admin/fuentes/oag');
  });

  it('resuelven el slug y redirigen la URL vieja con el id', () => {
    const procesos = [catalogo, oag, btsPropio];
    expect(resolverFuente(procesos, 'ourairports-aeropuertos')).toEqual({ proceso: catalogo });
    expect(resolverFuente(procesos, catalogo.id)).toEqual({ redirigir: '/admin/fuentes/ourairports-aeropuertos' });
    expect(resolverFuente(procesos, 'bts-2')).toEqual({ redirigir: '/admin/fuentes/bts' });
    expect(resolverFuente(procesos, 'otra')).toBeNull();
  });
});
