import { Injectable, Logger } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { PipelineConfiguration } from '../../ingesta/aplicacion/configuracion-proceso.js';
import type { Ejecucion } from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import {
  CARGA_NO_DISPONIBLE,
  CargasArchivo,
} from '../../ingesta/procesos/cargas-archivo.js';
import { CATALOG_TARGETS } from '../../ingesta/procesos/dto/proceso.dto.js';
import { ProcesosService } from '../../ingesta/procesos/procesos.service.js';
import { openCsvSource } from '../comun/adaptador/fuente-http.js';
import { PoliticaFuentes } from '../comun/adaptador/politica-fuentes.js';
import type { IntentoCatalogo } from '../../ingesta/procesos/ejecutor-proceso.js';
import { ImportacionCatalogoService } from './importacion-catalogo.service.js';

/** Lo que dejó un intento de importación, para cerrar la ejecución. */
export interface CatalogoImportado {
  dataset: string;
  resultado: {
    processed: number;
    inserted: number;
    discarded: number;
    excluded: number;
  };
  config: PipelineConfiguration;
}

/** Abre la fuente configurada (URL o archivo subido) e importa el dataset de un intento. */
@Injectable()
export class ImportadorCatalogo {
  private readonly logger = new Logger(ImportadorCatalogo.name);

  constructor(
    private readonly procesos: ProcesosService,
    private readonly importacion: ImportacionCatalogoService,
    private readonly politica: PoliticaFuentes,
    private readonly cargas: CargasArchivo,
  ) {}

  async importar(
    trabajo: IntentoCatalogo,
    registro: Ejecucion,
    intento: number,
  ): Promise<CatalogoImportado> {
    const dataset = CATALOG_TARGETS.find((d) => d === trabajo.dataset);
    if (!dataset) throw new Error('Dataset no soportado');
    const config = await this.procesos.validarConfiguracion(
      dataset,
      registro.instantaneaConfiguracion,
    );
    const resultado = await this.importacion.importar(
      dataset,
      this.abrirFuente(config),
      trabajo.ejecucionId,
      { configuration: config, intento },
    );
    return { dataset, resultado, config };
  }

  /** Un archivo subido se conserva mientras pueda reintentarse; completado, se borra. */
  async borrarArchivoCargado(
    ejecucionId: string,
    config?: PipelineConfiguration,
  ) {
    const conexion = config?.conexion;
    if (conexion?.tipoFuente !== 'archivo' || !conexion.archivoId) return;
    await this.cargas.borrar(conexion.archivoId).catch((error: unknown) => {
      this.logger.warn(`${ejecucionId}: no se pudo borrar el archivo cargado`);
      this.logger.warn(error);
    });
  }

  private abrirFuente({
    conexion,
    configuracionProgramacion,
  }: PipelineConfiguration) {
    const { politica, cargas } = this;
    return Readable.from(
      (async function* () {
        if (conexion.tipoFuente === 'archivo') {
          if (!conexion.archivoId) throw new Error(CARGA_NO_DISPONIBLE);
          yield* await cargas.leer(conexion.archivoId);
          return;
        }
        yield* await openCsvSource(
          conexion,
          politica,
          configuracionProgramacion.tiempoLimiteSegundos,
        );
      })(),
    );
  }
}
