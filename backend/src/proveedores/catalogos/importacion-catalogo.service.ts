import { PoliticaFuentes } from '../comun/adaptador/politica-fuentes.js';
import { extremosDistintos } from '../../catalogo/dominio/ruta.js';
import { Injectable, Logger } from '@nestjs/common';
import type { Readable } from 'node:stream';
import csv from 'csv-parser';
import { pipeline as proceso } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { FilaExcluida, FilaInvalida } from './adaptador/catalogo.js';
import {
  esDatasetOpenFlights,
  type CatalogDataset,
} from '../../catalogo/dominio/dataset.js';
import {
  leerFilaCatalogo,
  type LecturaCatalogo,
} from './adaptador/mapeo-fila.js';
import {
  ImportacionCatalogoRepository,
  type BaseEjecucion,
  type FilaEnLote,
  type MuestraPendiente,
  type PlanLote,
  type ReferenciasRuta,
} from './infraestructura/importacion-catalogo.repository.js';
import { redactSourceRow } from '../comun/adaptador/fuente-http.js';
import {
  proveedorDe,
  MAX_DISCARDED_SAMPLES_PER_JOB,
  type PipelineConfiguration,
} from '../../ingesta/aplicacion/configuracion-proceso.js';
import { recortarMuestra } from '../../ingesta/aplicacion/descartes.js';

/** La carga no puede dar resultado tal como están los datos: reintentarla no sirve. */
export class CargaImposible extends Error {}

export const SIN_AEROPUERTOS =
  'Primero cargá países y aeropuertos: sin ellos no se puede cargar ninguna ruta';

const TAMANO_LOTE_POR_DEFECTO = 2000;
/** Las exclusiones se parecen entre sí: pocas muestras, y el resto queda para los errores. */
const MAXIMO_MUESTRAS_EXCLUIDAS = 10;
const BYTES_MAXIMOS_FILA = 1024 * 1024;

/** Ejecución de catálogo a la que se atribuye la importación; sin ella, la carga no deja rastro. */
export interface OpcionesImportacion {
  configuration?: PipelineConfiguration;
  intento?: number;
}

/** Estado mutable de una importación: contadores, lote en curso y muestras por guardar. */
class Importacion {
  total = 0;
  inserted = 0;
  discarded = 0;
  excluded = 0;
  muestrasExcluidas = 0;
  omitidas = 0;
  normalizedCodes = 0;
  muestrasGuardadas = 0;
  lote: FilaEnLote[] = [];
  muestras: MuestraPendiente[] = [];

  constructor(
    readonly lectura: LecturaCatalogo,
    readonly base: BaseEjecucion,
    readonly ejecucionId: string | undefined,
    readonly intentoEnCola: number | undefined,
  ) {}

  get dataset() {
    return this.lectura.dataset;
  }

  descartar(
    numeroFila: number,
    motivo: string,
    sample: string,
    excluida = false,
  ) {
    this.discarded++;
    if (excluida) {
      this.excluded++;
      if (this.muestrasExcluidas >= MAXIMO_MUESTRAS_EXCLUIDAS) return;
      this.muestrasExcluidas++;
    }
    if (this.muestrasGuardadas >= MAX_DISCARDED_SAMPLES_PER_JOB) return;
    this.muestras.push({
      intento: this.base.intento,
      numeroFila: this.base.total + numeroFila,
      campo: motivo.includes(':') ? motivo.split(':')[0] : null,
      motivo,
      muestraOriginal: recortarMuestra(sample),
    });
    this.muestrasGuardadas++;
  }
}

@Injectable()
export class ImportacionCatalogoService {
  private readonly logger = new Logger(ImportacionCatalogoService.name);

  constructor(
    private readonly repositorio: ImportacionCatalogoRepository,
    private readonly politica: PoliticaFuentes,
  ) {}

  async importar(
    dataset: CatalogDataset,
    fuente: Readable,
    ejecucionId?: string,
    { configuration, intento }: OpcionesImportacion = {},
  ) {
    const esOurAirports =
      !!configuration && proveedorDe(configuration.conexion) === 'ourairports';
    if (!esOurAirports && !esDatasetOpenFlights(dataset))
      throw new Error('Países y aeropuertos se importan desde OurAirports');
    await this.exigirDependencias(dataset);
    const importacion = new Importacion(
      { dataset, esOurAirports, configuracion: configuration },
      await this.baseDe(ejecucionId, intento),
      ejecucionId,
      intento,
    );
    const checksum = createHash('sha256');
    await proceso(
      fuente,
      async function* (chunks: AsyncIterable<Buffer>) {
        for await (const chunk of chunks) {
          checksum.update(chunk);
          yield chunk;
        }
      },
      csv({
        headers: configuration?.conexion.csvConCabecera ? undefined : false,
        separator: configuration?.conexion.separadorCsv ?? ',',
        maxRowBytes: BYTES_MAXIMOS_FILA,
        strict: !!configuration?.conexion.csvConCabecera,
      }),
      (rows: AsyncIterable<Record<string, string>>) =>
        this.consumir(importacion, rows),
    );
    await this.cerrar(importacion, checksum.digest('hex'));
    const { total, discarded, excluded, inserted } = importacion;
    this.logger.log(
      `${dataset}: ${total} leidas, ${total - discarded} procesadas, ${inserted} nuevas, ${discarded} descartadas`,
    );
    const processed = total - discarded;
    return { total, processed, inserted, discarded, excluded };
  }

  /** Sin aeropuertos todas las rutas se descartarían: se avisa antes de leer la fuente. */
  private async exigirDependencias(dataset: CatalogDataset) {
    if (dataset === 'rutas' && !(await this.repositorio.hayAeropuertos()))
      throw new CargaImposible(SIN_AEROPUERTOS);
  }

  /** Progreso previo de la ejecución; falla si otro intento reemplazó al que importa. */
  private async baseDe(
    ejecucionId: string | undefined,
    intento: number | undefined,
  ): Promise<BaseEjecucion> {
    if (!ejecucionId) {
      exigirIntentoVigente(null, intento);
      return BASE_SIN_EJECUCION;
    }
    const before = await this.repositorio.ejecucion(ejecucionId);
    exigirIntentoVigente(before, intento);
    return {
      total: before.filasTotales,
      processed: before.filasProcesadas,
      inserted: before.filasInsertadas,
      discarded: before.filasDescartadas,
      excluded: before.filasExcluidas,
      intento: before.intento,
    };
  }

  private async consumir(
    importacion: Importacion,
    rows: AsyncIterable<Record<string, string>>,
  ) {
    const { ejecucionId, base, lectura } = importacion;
    const configuracion = lectura.configuracion;
    const tamanoLote =
      configuracion?.configuracionProgramacion.tamanoLote ??
      TAMANO_LOTE_POR_DEFECTO;
    if (ejecucionId) {
      importacion.muestrasGuardadas = await this.repositorio.contarMuestras(
        ejecucionId,
        base.intento,
      );
    }
    for await (const raw of rows) {
      exigirColumnasMapeadas(importacion, raw);
      importacion.total++;
      this.leerFila(importacion, raw);
      if (importacion.total % tamanoLote === 0)
        await this.escribirLote(importacion);
    }
    if (
      importacion.lote.length ||
      importacion.muestras.length ||
      importacion.total % tamanoLote !== 0
    )
      await this.escribirLote(importacion);
  }

  /** Solo los datos de la fila se descartan; cualquier otro error detiene la carga. */
  private leerFila(importacion: Importacion, raw: Record<string, string>) {
    const { lectura, total } = importacion;
    const configuracion = lectura.configuracion;
    const seguro = configuracion
      ? redactSourceRow(raw, configuracion.conexion, this.politica)
      : raw;
    const sample = recortarMuestra(JSON.stringify(seguro));
    try {
      const { fila, codigosNormalizados } = leerFilaCatalogo(lectura, raw);
      importacion.normalizedCodes += codigosNormalizados;
      importacion.lote.push({ row: fila, numeroFila: total, sample });
    } catch (error) {
      if (!(error instanceof FilaInvalida)) throw error;
      importacion.descartar(
        total,
        error.message,
        sample,
        error instanceof FilaExcluida,
      );
    }
  }

  private async escribirLote(importacion: Importacion) {
    const resultado = await this.repositorio.escribirLote(
      {
        dataset: importacion.dataset,
        esOurAirports: importacion.lectura.esOurAirports,
        entradas: importacion.lote,
        ejecucionId: importacion.ejecucionId,
        intentoEnCola: importacion.intentoEnCola,
        base: importacion.base,
        total: importacion.total,
        insertadas: importacion.inserted,
      },
      (referencias) => this.planificar(importacion, referencias),
    );
    importacion.inserted += resultado.insertadas;
    importacion.omitidas += resultado.omitidas;
    importacion.lote = [];
    importacion.muestras = [];
  }

  /** Las rutas se vinculan a sus aeropuertos y aerolíneas; las que no se pueden vincular se descartan. */
  private planificar(
    importacion: Importacion,
    referencias: ReferenciasRuta | null,
  ): PlanLote {
    const filas = referencias
      ? this.filasConReferencias(importacion, referencias)
      : importacion.lote.map(({ row }) => row);
    return {
      filas,
      muestras: importacion.muestras,
      descartadas: importacion.discarded,
      excluidas: importacion.excluded,
    };
  }

  private filasConReferencias(
    importacion: Importacion,
    resueltas: ReferenciasRuta,
  ) {
    return importacion.lote.flatMap((entrada, indice) => {
      const refs = resueltas[indice];
      if (refs?.motivo) {
        importacion.descartar(
          entrada.numeroFila,
          `identidad: ${refs.motivo}`,
          entrada.sample,
        );
        return [];
      }
      if (
        !refs?.origenId ||
        !refs.destinoId ||
        !extremosDistintos(refs.origenId, refs.destinoId)
      ) {
        importacion.descartar(
          entrada.numeroFila,
          'endpoints: ausentes, ambiguos o iguales',
          entrada.sample,
        );
        return [];
      }
      return [
        {
          ...entrada.row,
          id: refs.ofertaId,
          origenId: refs.origenId,
          destinoId: refs.destinoId,
          aerolineaId: refs.aerolineaId,
        },
      ];
    });
  }

  /** Deja los avisos de la carga y el checksum de la fuente en la ejecución. */
  private async cerrar(importacion: Importacion, checksum: string) {
    const { dataset, ejecucionId, base, omitidas, normalizedCodes } =
      importacion;
    if (!ejecucionId) return;
    await this.repositorio.cerrar({
      dataset,
      ejecucionId,
      intento: base.intento,
      exigirEnCurso: importacion.intentoEnCola !== undefined,
      omitidas,
      codigosNormalizados: normalizedCodes,
      checksum: importacion.lectura.configuracion ? checksum : null,
    });
  }
}

const BASE_SIN_EJECUCION: BaseEjecucion = {
  total: 0,
  processed: 0,
  inserted: 0,
  discarded: 0,
  excluded: 0,
  intento: 0,
};

/** Con un intento de cola, la ejecución debe seguir siendo la que lo corre. */
function exigirIntentoVigente(
  ejecucion: { intento: number; estado: string } | null,
  intento: number | undefined,
) {
  if (intento === undefined) return;
  if (ejecucion?.intento !== intento || ejecucion.estado !== 'running')
    throw new Error('El intento de catálogo fue reemplazado');
}

function exigirColumnasMapeadas(
  { total, lectura }: Importacion,
  raw: Record<string, string>,
) {
  if (
    total === 0 &&
    lectura.configuracion?.mapeoEsquema.some(
      (regla) => !Object.hasOwn(raw, regla.columnaOrigen),
    )
  )
    throw new Error('El mapeo referencia columnas que no existen');
}
