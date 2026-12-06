import { Injectable, Logger } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import {
  CicloEjecucion,
  CONTADORES_EN_CERO,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { EjecucionesRepository } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { CARGA_NO_DISPONIBLE } from '../../ingesta/procesos/cargas-archivo.js';
import type {
  EjecutorCatalogo,
  IntentoCatalogo,
} from '../../ingesta/procesos/ejecutor-proceso.js';
import { RegistroEjecutores } from '../../ingesta/procesos/registro-ejecutores.js';
import { SERVICIOS_CATALOGO } from './servicios-catalogo.js';
import {
  ImportadorCatalogo,
  type CatalogoImportado,
} from './importador-catalogo.service.js';

@Injectable()
export class EjecucionCatalogoService implements EjecutorCatalogo {
  private readonly logger = new Logger(EjecucionCatalogoService.name);

  constructor(
    private readonly ejecuciones: EjecucionesRepository,
    private readonly ciclo: CicloEjecucion,
    private readonly importador: ImportadorCatalogo,
    registro: RegistroEjecutores,
  ) {
    registro.registrarCatalogo(this);
    registro.registrarServicios(SERVICIOS_CATALOGO);
  }

  async procesar(trabajo: IntentoCatalogo) {
    const { ejecucionId, intentoBase, intentoEnCola, maximo } = trabajo;
    const registro = await this.ejecuciones.buscarOFallar(ejecucionId);
    if (!['pending', 'running'].includes(registro.estado)) return;
    const intento = registro.intento + 1;
    if (intentoEnCola > maximo || intento > intentoBase + maximo)
      throw new UnrecoverableError('La cola agotó los intentos de ingesta');
    return this.ciclo.ejecutar(
      {
        ejecucionId,
        intento,
        desde: registro,
        cambios: { ...CONTADORES_EN_CERO, checksumFuente: null },
        evento: `Inicio del intento ${intento}`,
      },
      {
        procesar: () => this.importador.importar(trabajo, registro, intento),
        publicar: (importado) => this.completar(trabajo, intento, importado),
        desenlace: (error) => {
          const mensaje = this.mensajeDeFallo(ejecucionId, error);
          const agotado =
            intentoEnCola >= maximo || intento >= intentoBase + maximo;
          return {
            fallo: {
              ejecucionId,
              intento,
              desde: ['running'],
              reintenta: !agotado,
              mensaje,
            },
            lanzar: new Error(mensaje),
          };
        },
      },
    );
  }

  private async completar(
    { ejecucionId }: IntentoCatalogo,
    intento: number,
    { dataset, resultado, config }: CatalogoImportado,
  ) {
    const { processed, inserted, discarded } = resultado;
    await this.ejecuciones.registrarEvento(
      ejecucionId,
      intento,
      'info',
      `${dataset}: ${processed} procesadas, ${inserted} nuevas, ${discarded} descartadas`,
    );
    const completada = await this.ejecuciones.completar(
      ejecucionId,
      intento,
      'Ingesta completada',
    );
    if (!completada) return;
    await this.importador.borrarArchivoCargado(ejecucionId, config);
    return {
      success: true,
      filasProcesadas: processed,
      filasInsertadas: inserted,
      filasDescartadas: discarded,
    };
  }

  /** Mensaje público del fallo; el detalle de esquema solo queda en el log. */
  private mensajeDeFallo(ejecucionId: string, error: unknown) {
    const mensaje =
      error instanceof Error && error.message === CARGA_NO_DISPONIBLE
        ? CARGA_NO_DISPONIBLE
        : 'Falló la lectura o persistencia del catálogo; el reintento es idempotente';
    const detalleEsquema =
      error instanceof Error &&
      'sqlState' in error &&
      (error.sqlState === '42703' || error.sqlState === '42P01')
        ? ` [PostgreSQL ${error.sqlState}] ${error.message}`
        : '';
    this.logger.error(`${ejecucionId}: ${mensaje}${detalleEsquema}`);
    return mensaje;
  }
}
