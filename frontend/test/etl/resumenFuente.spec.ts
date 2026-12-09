import { describe, expect, it } from 'vitest';
import type { EjecucionHistorial, ProcesoEtl } from '~/features/etl/types/etl';
import { resumenFuente } from '~/features/etl/utils/resumenFuente';

const proceso = (cambios: Partial<ProcesoEtl> = {}) =>
  ({ pausado: false, proximaEjecucion: null, scheduleDescription: 'Solo manual', ...cambios }) as ProcesoEtl;
const trabajo = (cambios: Partial<EjecucionHistorial> = {}) =>
  ({
    id: 'j', estado: 'completed', filasProcesadas: 100, filasDescartadas: 0, filasExcluidas: 0,
    iniciadoEn: '2026-12-08T10:00:00Z', finalizadoEn: '2026-12-08T10:01:00Z', mensajeError: null, ...cambios,
  }) as EjecucionHistorial;
const valores = (historial: EjecucionHistorial[], p = proceso()) => resumenFuente(p, historial).map((dato) => dato.valor);

describe('resumenFuente', () => {
  it('sin cargas lo dice en lugar de inventar un resultado', () => {
    expect(valores([])).toEqual(['Nunca se cargó', 'Solo manual', '—']);
  });

  it('se basa en la última carga terminada, no en la que está en curso', () => {
    const historial = [trabajo({ id: 'viva', estado: 'running' }), trabajo({ filasDescartadas: 12, filasExcluidas: 2 })];
    expect(valores(historial)).toEqual(['Salió bien', 'Solo manual', '10 filas con errores']);
  });

  it('una carga fallida y una fuente pausada se marcan como tales', () => {
    const [ultima, proxima, errores] = resumenFuente(proceso({ pausado: true }), [trabajo({ estado: 'failed', mensajeError: 'HTTP 500' })]);
    expect(ultima).toMatchObject({ valor: 'Falló', tono: 'error' });
    expect(proxima).toMatchObject({ valor: 'Pausada', tono: 'warning' });
    expect(errores).toMatchObject({ valor: 'La carga no terminó', detalle: 'HTTP 500' });
  });

  it('marca como advertencia la carga con muchos errores', () => {
    expect(resumenFuente(proceso(), [trabajo({ conAdvertencias: true, filasDescartadas: 40 })])[0]).toMatchObject({ valor: 'Con muchos errores', tono: 'warning' });
  });
});
