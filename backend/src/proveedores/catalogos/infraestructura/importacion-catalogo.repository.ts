import { Injectable } from '@nestjs/common';
import { escribirCatalogo } from '../../../catalogo/compartido/escritura-catalogo.js';
import type { CatalogDataset } from '../../../catalogo/dominio/dataset.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { CatalogRecord } from '../adaptador/catalogo.js';
import {
  resolveRouteBatch,
  upsertCatalogBatch,
} from './catalogo.repository.js';
import { storeOurAirportsBatch } from './ourairports.repository.js';

/** Fila leída del archivo, con su número y la muestra con la que se descartaría. */
export interface FilaEnLote {
  row: CatalogRecord;
  numeroFila: number;
  sample: string;
}

export interface MuestraPendiente {
  intento: number;
  numeroFila: number;
  campo: string | null;
  motivo: string;
  muestraOriginal: string;
}

/** Lo que la ejecución ya había procesado antes de este intento. */
export interface BaseEjecucion {
  total: number;
  processed: number;
  inserted: number;
  discarded: number;
  excluded: number;
  intento: number;
}

/** Referencias de una fila de ruta a sus aeropuertos, aerolínea y oferta. */
export type ReferenciasRuta = Awaited<ReturnType<typeof resolveRouteBatch>>;

/** Lote a escribir y el avance acumulado de la importación hasta antes de él. */
export interface LoteCatalogo {
  dataset: CatalogDataset;
  esOurAirports: boolean;
  entradas: FilaEnLote[];
  ejecucionId?: string;
  intentoEnCola?: number;
  base: BaseEjecucion;
  /** Filas leídas e insertadas hasta antes de este lote. */
  total: number;
  insertadas: number;
}

/** Decisión sobre las referencias resueltas: qué filas se guardan y qué se descartó. */
export interface PlanLote {
  filas: CatalogRecord[];
  muestras: MuestraPendiente[];
  /** Descartes acumulados de la importación, incluidos los de este lote. */
  descartadas: number;
  /** Parte de las descartadas que se dejó afuera a propósito. */
  excluidas: number;
}

/** Cierre de una importación: avisos y checksum de la fuente. */
export interface CierreImportacion {
  dataset: CatalogDataset;
  ejecucionId: string;
  intento: number;
  /** Con un intento de cola, el checksum solo se guarda si la ejecución sigue en curso. */
  exigirEnCurso: boolean;
  omitidas: number;
  codigosNormalizados: number;
  /** Solo las importaciones configuradas dejan el checksum de su fuente. */
  checksum: string | null;
}

/** Persistencia de la importación de catálogo: progreso previo, escritura de lotes y cierre. */
@Injectable()
export class ImportacionCatalogoRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Las rutas solo se pueden vincular si el catálogo ya tiene aeropuertos. */
  async hayAeropuertos() {
    return !!(await this.prisma.models.Aeropuerto.first());
  }

  /** La ejecución con su avance; lanza si no existe. */
  ejecucion(ejecucionId: string) {
    return this.prisma.models.Ejecucion.where({
      id: ejecucionId,
    }).firstOrThrow();
  }

  /** Muestras de descarte ya guardadas del intento, para no superar el tope por ejecución. */
  async contarMuestras(ejecucionId: string, intento: number) {
    const { count } = await this.prisma.models.MuestraDescartada.where({
      ejecucionId,
      intento,
    }).aggregate((a) => ({ count: a.count() }));
    return Number(count);
  }

  /**
   * Abre la transacción del lote, bajo el bloqueo del catálogo: verifica que el intento siga
   * vigente, resuelve las rutas, deja que `planificar` decida (sin I/O) qué filas se guardan y
   * qué se descartó, las guarda y registra el progreso de la ejecución.
   */
  escribirLote(
    lote: LoteCatalogo,
    planificar: (referencias: ReferenciasRuta | null) => PlanLote,
  ) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await verificarIntento(tx, lote);
      const referencias =
        lote.dataset === 'rutas' && lote.entradas.length
          ? await resolveRouteBatch(
              tx,
              lote.entradas.map(({ row }) => row),
            )
          : null;
      const plan = planificar(referencias);
      const resultado = plan.filas.length
        ? await guardarFilas(tx, lote, plan.filas)
        : { insertadas: 0, omitidas: 0 };
      await guardarProgreso(tx, lote, plan, resultado.insertadas);
      return resultado;
    });
  }

  /** Deja los avisos de la carga y el checksum de la fuente en la ejecución. */
  async cerrar(cierre: CierreImportacion) {
    const { dataset, ejecucionId, intento, omitidas, codigosNormalizados } =
      cierre;
    if (omitidas)
      await this.prisma.models.EventoEjecucion.create({
        ejecucionId,
        intento,
        nivel: 'info',
        mensaje: `${dataset}: ${omitidas} filas conservadas por archivo o protección manual`,
      });
    if (codigosNormalizados)
      await this.prisma.models.EventoEjecucion.create({
        ejecucionId,
        intento,
        nivel: 'warn',
        mensaje: `${dataset}: ${codigosNormalizados} códigos opcionales inválidos normalizados a NULL`,
      });
    if (cierre.checksum !== null)
      await this.prisma.models.Ejecucion.where({
        id: ejecucionId,
        intento,
        ...(cierre.exigirEnCurso && { estado: 'running' }),
      }).update({ checksumFuente: cierre.checksum });
  }
}

async function verificarIntento(
  tx: Transaction,
  { ejecucionId, intentoEnCola }: LoteCatalogo,
) {
  if (intentoEnCola === undefined || !ejecucionId) return;
  const activa = await tx.orm.public.Ejecucion.where({
    id: ejecucionId,
    intento: intentoEnCola,
    estado: 'running',
  })
    .forUpdate()
    .first();
  if (!activa) throw new Error('El intento de catálogo fue reemplazado');
}

function guardarFilas(
  tx: Transaction,
  { dataset, esOurAirports }: LoteCatalogo,
  filas: CatalogRecord[],
) {
  return esOurAirports
    ? storeOurAirportsBatch(tx, dataset, filas)
    : upsertCatalogBatch(tx, dataset, filas);
}

async function guardarProgreso(
  tx: Transaction,
  lote: LoteCatalogo,
  { muestras, descartadas, excluidas }: PlanLote,
  insertadasEnLote: number,
) {
  const { ejecucionId, base } = lote;
  if (!ejecucionId) return;
  if (muestras.length)
    await tx.orm.public.MuestraDescartada.createAndCount(
      muestras.map((sample) => ({ ...sample, ejecucionId })),
    );
  await tx.orm.public.Ejecucion.where({
    id: ejecucionId,
    intento: base.intento,
  }).update({
    filasTotales: base.total + lote.total,
    filasProcesadas: base.processed + lote.total - descartadas,
    filasInsertadas: base.inserted + lote.insertadas + insertadasEnLote,
    filasDescartadas: base.discarded + descartadas,
    filasExcluidas: base.excluded + excluidas,
  });
}
