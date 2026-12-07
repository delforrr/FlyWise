import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { CicloEjecucion } from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import type { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import type { CargasArchivo } from '../../ingesta/procesos/cargas-archivo.js';
import type { ProcesosService } from '../../ingesta/procesos/procesos.service.js';
import type { PoliticaFuentes } from '../comun/adaptador/politica-fuentes.js';
import { ImportadorCatalogo } from './importador-catalogo.service.js';
import { EjecucionCatalogoService } from './ejecucion-catalogo.service.js';
import type { IntentoCatalogo } from '../../ingesta/procesos/ejecutor-proceso.js';
import { RegistroEjecutores } from '../../ingesta/procesos/registro-ejecutores.js';
import {
  CargaImposible,
  SIN_AEROPUERTOS,
  type ImportacionCatalogoService,
} from './importacion-catalogo.service.js';

describe('EjecucionCatalogoService', () => {
  const config = {
    conexion: { tipoFuente: 'http_stream', urlEndpoint: 'https://x/y.csv' },
    configuracionProgramacion: { tiempoLimiteSegundos: 300 },
  };
  const registro = {
    id: 'job-1',
    estado: 'pending',
    intento: 0,
    instantaneaConfiguracion: config,
  };
  const trabajo: IntentoCatalogo = {
    ejecucionId: 'job-1',
    dataset: 'aeropuertos',
    intentoBase: 0,
    intentoEnCola: 1,
    maximo: 1,
  };
  const ejecuciones = {
    buscarOFallar: jest.fn<() => Promise<unknown>>(),
    iniciar: jest.fn<() => Promise<boolean>>(),
    fallar: jest.fn<(fallo: unknown) => Promise<boolean>>(),
    completar: jest.fn<() => Promise<boolean>>(),
    registrarEvento: jest.fn<() => Promise<void>>(),
  };
  const importar = jest.fn<() => Promise<unknown>>();
  const validarConfiguracion = jest.fn<() => Promise<unknown>>();
  const servicio = new EjecucionCatalogoService(
    ejecuciones as unknown as EjecucionesRepository,
    new CicloEjecucion(ejecuciones),
    new ImportadorCatalogo(
      { validarConfiguracion } as unknown as ProcesosService,
      { importar } as unknown as ImportacionCatalogoService,
      {} as PoliticaFuentes,
      {} as CargasArchivo,
    ),
    new RegistroEjecutores(),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    ejecuciones.buscarOFallar.mockResolvedValue(registro);
    ejecuciones.iniciar.mockResolvedValue(true);
    ejecuciones.completar.mockResolvedValue(true);
    validarConfiguracion.mockResolvedValue(config);
    importar.mockResolvedValue({
      total: 3,
      processed: 2,
      inserted: 1,
      discarded: 1,
      excluded: 0,
    });
  });

  it('reinicia los contadores del intento e importa la fuente configurada', async () => {
    await expect(servicio.procesar(trabajo)).resolves.toEqual({
      success: true,
      filasProcesadas: 2,
      filasInsertadas: 1,
      filasDescartadas: 1,
    });
    expect(ejecuciones.iniciar).toHaveBeenCalledWith(
      expect.objectContaining({
        intento: 1,
        cambios: expect.objectContaining({
          filasTotales: 0,
          filasProcesadas: 0,
          filasInsertadas: 0,
          filasDescartadas: 0,
          filasExcluidas: 0,
          checksumFuente: null,
        }),
      }),
    );
    expect(importar).toHaveBeenCalledWith(
      'aeropuertos',
      expect.objectContaining({ pipe: expect.any(Function) }),
      'job-1',
      { configuration: config, intento: 1 },
    );
    expect(ejecuciones.completar).toHaveBeenCalledWith(
      'job-1',
      1,
      'Carga completada',
    );
  });

  it('no procesa una ejecución que ya terminó', async () => {
    ejecuciones.buscarOFallar.mockResolvedValue({
      ...registro,
      estado: 'completed',
    });
    await expect(servicio.procesar(trabajo)).resolves.toBeUndefined();
    expect(ejecuciones.iniciar).not.toHaveBeenCalled();
  });

  it('no completa un intento que otro proceso reemplazó', async () => {
    ejecuciones.iniciar.mockResolvedValue(false);
    await expect(servicio.procesar(trabajo)).resolves.toBeUndefined();
    expect(importar).not.toHaveBeenCalled();
  });

  it('falla la ejecución si el dataset no está soportado', async () => {
    await expect(
      servicio.procesar({ ...trabajo, dataset: 'desconocido' }),
    ).rejects.toThrow();
    expect(importar).not.toHaveBeenCalled();
    expect(ejecuciones.fallar).toHaveBeenCalledWith(
      expect.objectContaining({ reintenta: false }),
    );
  });

  it('conserva el estado mientras la cola tenga intentos', async () => {
    importar.mockRejectedValueOnce(new Error('red'));
    await expect(servicio.procesar({ ...trabajo, maximo: 3 })).rejects.toThrow(
      /^Falló la lectura/,
    );
    expect(ejecuciones.fallar).toHaveBeenCalledWith(
      expect.objectContaining({ reintenta: true }),
    );
  });

  it('falla sin reintentar y explica qué cargar primero', async () => {
    importar.mockRejectedValueOnce(new CargaImposible(SIN_AEROPUERTOS));
    await expect(servicio.procesar({ ...trabajo, maximo: 3 })).rejects.toThrow(
      SIN_AEROPUERTOS,
    );
    expect(ejecuciones.fallar).toHaveBeenCalledWith(
      expect.objectContaining({ reintenta: false, mensaje: SIN_AEROPUERTOS }),
    );
  });

  it('falla una carga que descartó todas las filas', async () => {
    importar.mockResolvedValueOnce({
      processed: 0,
      inserted: 0,
      discarded: 3,
      excluded: 0,
    });
    await expect(servicio.procesar(trabajo)).rejects.toThrow(
      /No se cargó ninguna fila/,
    );
    expect(ejecuciones.completar).not.toHaveBeenCalled();
    expect(ejecuciones.fallar).toHaveBeenCalledWith(
      expect.objectContaining({ reintenta: false }),
    );
  });

  it('advierte en la actividad si descartó más del 25 %', async () => {
    importar.mockResolvedValueOnce({
      processed: 7,
      inserted: 7,
      discarded: 3,
      excluded: 0,
    });
    await servicio.procesar(trabajo);
    expect(ejecuciones.registrarEvento).toHaveBeenCalledWith(
      'job-1',
      1,
      'warn',
      expect.stringContaining('más del 25 %'),
    );
    expect(ejecuciones.completar).toHaveBeenCalled();
  });

  it('no advierte por las filas excluidas a propósito', async () => {
    importar.mockResolvedValueOnce({
      processed: 5,
      inserted: 5,
      discarded: 4,
      excluded: 4,
    });
    await servicio.procesar(trabajo);
    expect(ejecuciones.registrarEvento).not.toHaveBeenCalledWith(
      'job-1',
      1,
      'warn',
      expect.anything(),
    );
  });

  it('rechaza el intento si la cola ya agotó los suyos', async () => {
    await expect(
      servicio.procesar({ ...trabajo, intentoEnCola: 2 }),
    ).rejects.toThrow('agotó los intentos');
    expect(ejecuciones.iniciar).not.toHaveBeenCalled();
  });

  it.each([
    ['42703', 'column "vuelos_sin_evidencia" does not exist', true],
    ['42P01', 'relation "identidades_aerolinea" does not exist', true],
    [undefined, 'password=secret', false],
  ])(
    'registra solo el detalle de errores de esquema (%s)',
    async (sqlState, detalle, visible) => {
      const log = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      importar.mockRejectedValueOnce(
        Object.assign(new Error(detalle), { sqlState }),
      );
      try {
        await expect(servicio.procesar(trabajo)).rejects.toThrow(
          /^Falló la lectura/,
        );
        expect(ejecuciones.fallar).toHaveBeenCalledWith(
          expect.objectContaining({
            mensaje: expect.not.stringContaining(detalle) as string,
          }),
        );
        expect(log).toHaveBeenCalledWith(
          visible
            ? expect.stringContaining(`[PostgreSQL ${sqlState}] ${detalle}`)
            : expect.not.stringContaining(detalle),
        );
      } finally {
        log.mockRestore();
      }
    },
  );
});
