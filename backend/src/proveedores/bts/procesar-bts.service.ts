import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import {
  CicloEjecucion,
  CONTADORES_EN_CERO,
} from '../../ingesta/aplicacion/ciclo-ejecucion.js';
import { exigirIngestaDisponible } from '../../ingesta/servicios/admision-operaciones.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { abrirCsvBts, descargarBts } from './adaptador/fuente-bts.js';
import { INTENTOS_BTS } from './bts.constants.js';
import { EjecucionesBts } from './ejecuciones-bts.service.js';
import {
  ImportarMesBts,
  type FuenteMesBts,
} from './importar-mes-bts.service.js';
import { PreparacionBtsRepository } from './infraestructura/preparacion-bts.repository.js';
import { urlBts } from './periodo-bts.js';
import { ProgresoBts, type ContextoBts } from './progreso-bts.js';

/** Un intento de importar un mes: descarga la fuente y corre el ciclo de la ejecución. */
@Injectable()
export class ProcesarBts {
  constructor(
    private readonly ejecuciones: EjecucionesBts,
    private readonly ciclo: CicloEjecucion<Transaction>,
    private readonly mes: ImportarMesBts,
    private readonly preparacion: PreparacionBtsRepository,
  ) {}

  async importar(
    ejecucionId: string,
    periodo: string,
    path?: string,
    quedanIntentos = false,
  ) {
    let download: Awaited<ReturnType<typeof descargarBts>> | undefined;
    let csvSource: Awaited<ReturnType<typeof abrirCsvBts>> | undefined;
    try {
      return await this.procesar(
        ejecucionId,
        periodo,
        async () => {
          if (!path) {
            download = await descargarBts(urlBts(periodo));
            path = download.path;
          }
          csvSource = await abrirCsvBts(path);
          return csvSource.stream;
        },
        quedanIntentos,
      );
    } finally {
      csvSource?.close();
      await download?.cleanup();
    }
  }

  async procesar(
    ejecucionId: string,
    periodo: string,
    source: FuenteMesBts,
    quedanIntentos = false,
  ) {
    const job = await this.ejecuciones.buscar(ejecucionId);
    if (!job) throw new NotFoundException('Ejecución BTS inexistente');
    if (job.estado === 'completed' || job.estado === 'ready')
      return {
        procesadas: job.filasProcesadas,
        insertadas: job.filasInsertadas,
        descartadas: job.filasDescartadas,
      };
    if (job.intento >= INTENTOS_BTS)
      throw new UnrecoverableError('BTS agotó los intentos de esta ejecución');
    const intento = job.intento + 1;
    const contexto: ContextoBts = {
      ejecucionId,
      intento,
      periodo,
      progreso: new ProgresoBts(),
    };
    return this.ciclo.ejecutar(
      {
        ejecucionId,
        intento,
        desde: job,
        cambios: CONTADORES_EN_CERO,
        evento: `Inicio de BTS ${periodo}`,
        // El lock serializa la admisión: una ejecución fallida compite por el cupo.
        antes: async (tx) => {
          if (job.estado === 'failed') await exigirIngestaDisponible(tx);
        },
        despues: (tx) => this.preparacion.descartar(tx, ejecucionId),
      },
      {
        reemplazada: () => {
          throw new ConflictException('La ejecución BTS cambió de estado');
        },
        procesar: () => this.mes.leer(contexto, source),
        publicar: (checksumFuente) =>
          this.mes.guardar(contexto, checksumFuente),
        desenlace: (error) =>
          this.mes.desenlace(contexto, quedanIntentos, error),
      },
    );
  }
}
