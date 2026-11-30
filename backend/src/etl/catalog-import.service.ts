import { extremosDistintos } from '../entities/rutas/domain/ruta.js';
import { readOpenFlightsRow } from '../adapters/openflights/openflights.js';
import { readOurAirportsRow } from '../adapters/ourairports/ourairports.js';
import { storeOurAirportsBatch } from '../infrastructure/postgres/ourairports-store.js';
import { escribirCatalogo } from '../catalogos/catalog-state.js';
import { avisarCambio } from '../infrastructure/cache/cambios-publicados.js';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import type { Readable } from 'node:stream';
import csv from 'csv-parser';
import { pipeline as proceso } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import {
  catalogValue,
  claveRutaFuente,
  normalizeCatalogRow,
  type CatalogDataset,
  type CatalogRecord,
} from '../adapters/catalog.js';
import { upsertCatalogBatch, resolveRouteBatch } from './catalog-store.js';
import { redactSourceRow } from '../adapters/http-source.js';
import {
  proveedorDe,
  MAX_DISCARDED_SAMPLES_PER_JOB,
  type PipelineConfiguration,
} from '../adapters/pipeline-configuration.js';
import { linkCatalogCountries } from '../catalogos/link-catalog-countries.js';
import type { Transaction } from '../infrastructure/postgres/db.js';

@Injectable()
export class CatalogImportService {
  private readonly logger = new Logger(CatalogImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async importCatalog(
    dataset: CatalogDataset,
    fuente: Readable,
    ejecucionId?: string,
    configuration?: PipelineConfiguration,
    intento?: number,
  ) {
    const checksum = createHash('sha256');
    const headers = configuration?.conexion.csvConCabecera ? undefined : false;
    const tamanoLote =
      configuration?.configuracionProgramacion.tamanoLote ?? 2000;
    let total = 0,
      inserted = 0,
      discarded = 0;
    let batch: { row: CatalogRecord; numeroFila: number; sample: string }[] =
      [];
    let samples: {
      intento: number;
      numeroFila: number;
      campo: string | null;
      motivo: string;
      muestraOriginal: string;
    }[] = [];
    let sampleCount = 0;
    let normalizedCodes = 0;
    let omitidas = 0;
    const before = ejecucionId
      ? await this.prisma.models.EjecucionEtl.where({
          id: ejecucionId,
        }).firstOrThrow()
      : null;
    if (
      intento !== undefined &&
      (before?.intento !== intento || before.estado !== 'running')
    )
      throw new Error('El intento de catálogo fue reemplazado');
    const verificarIntento = async (tx: Transaction) => {
      if (intento === undefined || !ejecucionId) return;
      const activa = await tx.orm.public.EjecucionEtl.where({
        id: ejecucionId,
        intento,
        estado: 'running',
      })
        .forUpdate()
        .first();
      if (!activa) throw new Error('El intento de catálogo fue reemplazado');
    };
    const base = {
      total: before?.filasTotales ?? 0,
      processed: before?.filasProcesadas ?? 0,
      inserted: before?.filasInsertadas ?? 0,
      discarded: before?.filasDescartadas ?? 0,
    };
    const recordDiscard = (
      numeroFila: number,
      motivo: string,
      sample: string,
    ) => {
      discarded++;
      if (sampleCount < MAX_DISCARDED_SAMPLES_PER_JOB) {
        samples.push({
          intento: before?.intento ?? 0,
          numeroFila: base.total + numeroFila,
          campo: motivo.includes(':') ? motivo.split(':')[0] : null,
          motivo,
          muestraOriginal: sample.slice(0, 4096),
        });
        sampleCount++;
      }
    };
    if (ejecucionId) {
      const count = await this.prisma.models.MuestraDescartadaEtl.where({
        ejecucionId,
        intento: before?.intento ?? 0,
      }).aggregate((a) => ({ count: a.count() }));
      sampleCount = Number(count.count);
    }
    const flush = async () => {
      await escribirCatalogo(this.prisma.db, async (tx) => {
        await verificarIntento(tx);
        let rows = batch.map(({ row }) => row);
        if (dataset === 'rutas' && rows.length) {
          const resolved = await resolveRouteBatch(tx, rows);
          rows = batch.flatMap((entry, index) => {
            const refs = resolved[index];
            if (refs?.motivo) {
              recordDiscard(
                entry.numeroFila,
                `identidad: ${refs.motivo}`,
                entry.sample,
              );
              return [];
            }
            if (
              !refs?.origenId ||
              !refs.destinoId ||
              !extremosDistintos(refs.origenId, refs.destinoId)
            ) {
              recordDiscard(
                entry.numeroFila,
                'endpoints: ausentes, ambiguos o iguales',
                entry.sample,
              );
              return [];
            }
            return [
              {
                ...entry.row,
                id: refs.ofertaId,
                origenId: refs.origenId,
                destinoId: refs.destinoId,
                aerolineaId: refs.aerolineaId,
              },
            ];
          });
        }
        if (rows.length) {
          const resultado =
            (configuration && proveedorDe(configuration.conexion)) ===
            'ourairports'
              ? await storeOurAirportsBatch(tx, dataset, rows)
              : await upsertCatalogBatch(tx, dataset, rows);
          inserted += resultado.insertadas;
          omitidas += resultado.omitidas;
        }
        if (ejecucionId) {
          if (samples.length)
            await tx.orm.public.MuestraDescartadaEtl.createAndCount(
              samples.map((sample) => ({ ...sample, ejecucionId })),
            );
          await tx.orm.public.EjecucionEtl.where({
            id: ejecucionId,
            intento: before?.intento ?? 0,
          }).update({
            filasTotales: base.total + total,
            filasProcesadas: base.processed + total - discarded,
            filasInsertadas: base.inserted + inserted,
            filasDescartadas: base.discarded + discarded,
          });
        }
      });
      batch = [];
      samples = [];
    };
    await proceso(
      fuente,
      async function* (chunks: AsyncIterable<Buffer>) {
        for await (const chunk of chunks) {
          checksum.update(chunk);
          yield chunk;
        }
      },
      csv({
        headers,
        separator: configuration?.conexion.separadorCsv ?? ',',
        maxRowBytes: 1024 * 1024,
        strict: Boolean(headers === undefined),
      }),
      async (rows: AsyncIterable<Record<string, string>>) => {
        for await (const raw of rows) {
          if (
            total === 0 &&
            configuration?.mapeoEsquema.some(
              (rule) => !Object.hasOwn(raw, rule.columnaOrigen),
            )
          )
            throw new Error('El mapeo referencia columnas que no existen');
          total++;
          const safe = configuration
            ? redactSourceRow(raw, configuration.conexion)
            : raw;
          const sample = JSON.stringify(safe).slice(0, 4096);
          try {
            let mapped: Record<string, unknown> = {};
            if (
              (configuration && proveedorDe(configuration.conexion)) ===
              'ourairports'
            ) {
              mapped = readOurAirportsRow(dataset, raw);
            } else if (configuration) {
              for (const rule of configuration.mapeoEsquema) {
                let value: string | number | boolean | null | undefined =
                  raw[rule.columnaOrigen];
                if (rule.transform === 'uppercase')
                  value = String(value ?? '').toUpperCase();
                if (rule.transform === 'trim')
                  value = String(value ?? '').trim();
                if (rule.transform === 'to_number')
                  value =
                    value == null ||
                    String(value).trim() === '' ||
                    value === String.raw`\N`
                      ? null
                      : Number(value);
                if (rule.transform === 'to_boolean') {
                  const text = String(value ?? '')
                    .trim()
                    .toUpperCase();
                  if (
                    text &&
                    text !== String.raw`\N` &&
                    !['Y', 'N', 'TRUE', 'FALSE', '1', '0'].includes(text)
                  )
                    throw new Error(`${rule.campoDestino}: booleano invalido`);
                  value =
                    !text || text === String.raw`\N`
                      ? null
                      : ['Y', 'TRUE', '1'].includes(text);
                }
                if (typeof value === 'number' && !Number.isFinite(value))
                  throw new Error(`${rule.campoDestino}: número no finito`);
                if (rule.required && catalogValue(value) === null)
                  throw new Error(`${rule.campoDestino}: obligatorio`);
                mapped[rule.campoDestino] = value;
              }
            } else {
              mapped = readOpenFlightsRow(dataset, raw);
            }
            const normalized =
              (configuration && proveedorDe(configuration.conexion)) ===
              'ourairports'
                ? (mapped as CatalogRecord)
                : normalizeCatalogRow(dataset, mapped);
            if (dataset === 'rutas')
              normalized.claveImportacion = claveRutaFuente(normalized);
            for (const rule of configuration?.mapeoEsquema ?? []) {
              if (rule.required && normalized[rule.campoDestino] === null)
                throw new Error(`${rule.campoDestino}: obligatorio o inválido`);
            }
            for (const campo of [
              'iata',
              'icao',
              'codigoIso',
              'codigoOrigen',
              'codigoDestino',
              'codigoAerolinea',
            ]) {
              const original = catalogValue(mapped[campo]);
              if (
                original &&
                !['-', 'N/A'].includes(original.toUpperCase()) &&
                normalized[campo] === null
              ) {
                normalizedCodes++;
                normalized[`${campo}Invalid`] = true;
              }
            }
            batch.push({
              row: normalized,
              numeroFila: total,
              sample,
            });
          } catch (error) {
            recordDiscard(
              total,
              error instanceof Error ? error.message : 'row: invalida',
              sample,
            );
          }
          if (total % tamanoLote === 0) await flush();
        }
        if (batch.length || samples.length || total % tamanoLote !== 0)
          await flush();
      },
    );
    if (total > discarded && dataset !== 'rutas') {
      if (intento === undefined) {
        await linkCatalogCountries(this.prisma.db);
        // Este vínculo escribe fuera de escribirCatalogo: avisar tras su commit.
        await avisarCambio('catalogo');
      } else
        await escribirCatalogo(this.prisma.db, async (tx) => {
          await verificarIntento(tx);
          await linkCatalogCountries(tx);
        });
    }
    if (omitidas && ejecucionId)
      await this.prisma.models.EventoEjecucionEtl.create({
        ejecucionId,
        intento: before?.intento ?? 0,
        nivel: 'info',
        mensaje: `${dataset}: ${omitidas} filas conservadas por archivo o protección manual`,
      });
    if (normalizedCodes && ejecucionId)
      await this.prisma.models.EventoEjecucionEtl.create({
        ejecucionId,
        intento: before?.intento ?? 0,
        nivel: 'warn',
        mensaje: `${dataset}: ${normalizedCodes} códigos opcionales inválidos normalizados a NULL`,
      });
    if (ejecucionId && configuration)
      await this.prisma.models.EjecucionEtl.where({
        id: ejecucionId,
        intento: before?.intento ?? 0,
        ...(intento !== undefined && { estado: 'running' }),
      }).update({
        checksumFuente: checksum.digest('hex'),
      });
    this.logger.log(
      `${dataset}: ${total} leidas, ${total - discarded} procesadas, ${inserted} nuevas, ${discarded} descartadas`,
    );
    return { total, processed: total - discarded, inserted, discarded };
  }
}
