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
import { abrirCsvVra, urlCsvVra } from './adaptador/fuente-vra.js';
import { INTENTOS_ANAC_BRASIL } from './anac-brasil.constants.js';
import {
  ImportarMesVra,
  type FuenteMesVra,
} from './importar-mes-vra.service.js';
import { EjecucionesAnacBrasilRepository } from './infraestructura/ejecuciones-anac-brasil.repository.js';
import { PreparacionVraRepository } from './infraestructura/preparacion-vra.repository.js';
import { ProgresoVra, type ContextoVra } from './progreso-vra.js';

/** Un intento de importar un mes: abre el CSV publicado y corre el ciclo de la ejecución. */
@Injectable()
export class ProcesarVra {
  constructor(
    private readonly ejecuciones: EjecucionesAnacBrasilRepository,
    private readonly ciclo: CicloEjecucion<Transaction>,
    private readonly mes: ImportarMesVra,
    private readonly preparacion: PreparacionVraRepository,
  ) {}

  /** Descarga el mes del portal de ANAC; el stream se abre recién al empezar el intento. */
  async importar(ejecucionId: string, periodo: string, quedanIntentos = false) {
    const progreso = new ProgresoVra();
    let abierto: Awaited<ReturnType<typeof abrirCsvVra>> | undefined;
    try {
      return await this.procesar(
        ejecucionId,
        periodo,
        async () => {
          const url = await urlCsvVra(periodo);
          if (!url)
            throw new UnrecoverableError(
              `ANAC todavía no publicó el VRA de ${periodo}`,
            );
          abierto = await abrirCsvVra(url);
          progreso.bytesTotales = abierto.bytes;
          return abierto.stream;
        },
        { quedanIntentos, progreso },
      );
    } finally {
      abierto?.stream.destroy();
    }
  }

  async procesar(
    ejecucionId: string,
    periodo: string,
    source: FuenteMesVra,
    { quedanIntentos = false, progreso = new ProgresoVra() } = {},
  ) {
    const job = await this.ejecuciones.buscarEjecucion(ejecucionId);
    if (!job)
      throw new NotFoundException('Ejecución de ANAC Brasil inexistente');
    if (job.estado === 'completed' || job.estado === 'ready')
      return {
        procesadas: job.filasProcesadas,
        insertadas: job.filasInsertadas,
        descartadas: job.filasDescartadas,
      };
    if (job.intento >= INTENTOS_ANAC_BRASIL)
      throw new UnrecoverableError(
        'ANAC Brasil agotó los intentos de esta ejecución',
      );
    const intento = job.intento + 1;
    const contexto: ContextoVra = { ejecucionId, intento, periodo, progreso };
    return this.ciclo.ejecutar(
      {
        ejecucionId,
        intento,
        desde: job,
        cambios: CONTADORES_EN_CERO,
        evento: `Inicio del VRA ${periodo}`,
        // El lock serializa la admisión: una ejecución fallida compite por el cupo.
        antes: async (tx) => {
          if (job.estado === 'failed') await exigirIngestaDisponible(tx);
        },
        despues: (tx) => this.preparacion.descartar(tx, ejecucionId),
      },
      {
        reemplazada: () => {
          throw new ConflictException(
            'La ejecución de ANAC Brasil cambió de estado',
          );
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
