import { aCargaDto } from './carga.dto.js';

const ejecucion = {
  id: 'a',
  estado: 'failed' as const,
  periodo: '2026-11',
  intento: 1,
  filasTotales: 0,
  filasProcesadas: 0,
  filasDescartadas: 0,
  filasExcluidas: 0,
  resultado: { causa: 'NO_PUBLICADO' },
  mensajeError: 'sin datos',
  iniciadoEn: null,
  finalizadoEn: null,
};
const detalle = {
  reintentaDesde: ['failed'] as const,
  vigentes: new Set<string>(),
};

describe('aCargaDto', () => {
  it('expone la causa guardada de una carga fallida', () => {
    expect(aCargaDto(ejecucion, detalle)).toMatchObject({
      causa: 'NO_PUBLICADO',
      reintentable: true,
      vigente: false,
    });
  });
  it('trata un fallo sin causa como interno y no arrastra la de un éxito', () => {
    expect(aCargaDto({ ...ejecucion, resultado: null }, detalle).causa).toBe(
      'INTERNO',
    );
    expect(
      aCargaDto({ ...ejecucion, estado: 'completed' }, detalle).causa,
    ).toBeNull();
  });
  it('calcula la tasa de éxito sin contar las filas excluidas a propósito', () => {
    const carga = aCargaDto(
      {
        ...ejecucion,
        estado: 'completed',
        filasProcesadas: 90,
        filasDescartadas: 30,
        filasExcluidas: 20,
      },
      detalle,
    );
    expect(carga.tasaExitoPercent).toBe(90);
    expect(aCargaDto(ejecucion, detalle).tasaExitoPercent).toBeNull();
  });
});
