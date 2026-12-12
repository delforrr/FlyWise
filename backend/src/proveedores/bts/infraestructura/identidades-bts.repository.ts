import { Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import type { Transaction } from '../../../infraestructura/postgres/db.js';
import { bloquear } from '../../../infraestructura/postgres/bloqueo-transaccional.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import type { OperacionBts } from '../adaptador/operacion-bts.js';
import type { ConsultaBtsDto, CorrespondenciaBtsDto } from '../dto/bts.dto.js';
import type { ContextoBts } from '../progreso-bts.js';
import { verificarIntentoBts } from './verificar-intento.js';
import { ahoraUtc } from '../../../infraestructura/postgres/timestamp.js';

type TipoIdentidadBts = ConsultaBtsDto['tipo'];

/** Pendientes: sin rechazar; rechazadas: con fecha de rechazo. */
function conRechazo<Condicion>(
  rechazadoEn: { isNull(): Condicion; isNotNull(): Condicion },
  estado: ConsultaBtsDto['estado'],
): Condicion {
  return estado === 'rechazada'
    ? rechazadoEn.isNotNull()
    : rechazadoEn.isNull();
}

/** Identidades BTS (aeropuertos y operadores) y su correspondencia con el catálogo. */
@Injectable()
export class IdentidadesBtsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Registra las identidades del lote y vincula las que tienen un único candidato. */
  registrar({ ejecucionId, intento }: ContextoBts, lote: OperacionBts[]) {
    const input = JSON.stringify(lote);
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'bts');
      await verificarIntentoBts(tx, ejecucionId, intento);
      await this.insertarAeropuertos(tx, input);
      await this.insertarOperadores(tx, input);
      await this.vincularAeropuertos(tx, input);
      await this.vincularOperadores(tx, input);
    });
  }

  /** Identidades BTS sin resolver, paginadas; el total es 0 si la página está vacía. */
  async pendientes(dto: ConsultaBtsDto) {
    return dto.tipo === 'operadores'
      ? this.pendientesOperadores(dto)
      : this.pendientesAeropuertos(dto);
  }

  private async pendientesOperadores(dto: ConsultaBtsDto) {
    const pendientes = this.prisma.models.IdentidadAerolinea.where({
      proveedor: 'BTS',
      aerolineaId: null,
    }).where((i) => conRechazo(i.rechazadoEn, dto.estado));
    const [filas, { total }] = await Promise.all([
      pendientes
        .select('identificador', 'observacion')
        .orderBy((i) => i.identificador.asc())
        .offset(desplazamiento(dto))
        .limit(dto.limite)
        .all(),
      pendientes.aggregate((i) => ({ total: i.count() })),
    ]);
    return { filas, total: filas.length ? total : 0 };
  }

  private async pendientesAeropuertos(dto: ConsultaBtsDto) {
    const pendientes = this.prisma.models.IdentidadAeropuerto.where({
      proveedor: 'BTS',
      aeropuertoId: null,
    }).where((i) => conRechazo(i.rechazadoEn, dto.estado));
    const [filas, { total }] = await Promise.all([
      pendientes
        .select('identificador', 'observacion')
        .orderBy((i) => i.identificador.asc())
        .offset(desplazamiento(dto))
        .limit(dto.limite)
        .all(),
      pendientes.aggregate((i) => ({ total: i.count() })),
    ]);
    return { filas, total: filas.length ? total : 0 };
  }

  /**
   * Abre la transacción de la correspondencia, bajo el bloqueo `bts`. `entidad-invalida` si la
   * entidad no existe o está archivada; `conflicto` si ya estaba resuelta, no existe o el
   * aeropuerto está vinculado a otra identidad BTS. En ambos casos no se escribe nada.
   */
  resolver(dto: CorrespondenciaBtsDto) {
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'bts');
      const cambio =
        dto.tipo === 'operadores'
          ? await resolverOperador(tx, dto.identificador, dto.entidadId)
          : await resolverAeropuerto(tx, dto.identificador, dto.entidadId);
      return cambio;
    });
  }

  /**
   * Rechaza todas las identidades pendientes del tipo y devuelve cuántas. Una identidad
   * rechazada deja de listarse, no se vincula sola y sus filas se siguen descartando.
   */
  rechazarPendientes(tipo: TipoIdentidadBts) {
    const rechazadoEn = ahoraUtc();
    return this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'bts');
      const filtro = { proveedor: 'BTS' as const, rechazadoEn: null };
      return tipo === 'operadores'
        ? tx.orm.public.IdentidadAerolinea.where({
            ...filtro,
            aerolineaId: null,
          }).updateAndCount({ rechazadoEn })
        : tx.orm.public.IdentidadAeropuerto.where({
            ...filtro,
            aeropuertoId: null,
          }).updateAndCount({ rechazadoEn });
    });
  }

  /** Rechaza o restaura una identidad sin vincular; `false` si no existe o ya está vinculada. */
  async cambiarRechazo(
    tipo: TipoIdentidadBts,
    identificador: string,
    rechazado: boolean,
  ) {
    const rechazadoEn = rechazado ? ahoraUtc() : null;
    const clave = { proveedor: 'BTS' as const, identificador };
    const cambios =
      tipo === 'operadores'
        ? await this.prisma.models.IdentidadAerolinea.where({
            ...clave,
            aerolineaId: null,
          }).updateAndCount({ rechazadoEn })
        : await this.prisma.models.IdentidadAeropuerto.where({
            ...clave,
            aeropuertoId: null,
          }).updateAndCount({ rechazadoEn });
    return cambios > 0;
  }

  async correspondencias(lote: OperacionBts[]) {
    const aeropuertos = [
      ...new Set(lote.flatMap((fila) => [fila.origenBts, fila.destinoBts])),
    ];
    const operadores = [...new Set(lote.map((fila) => fila.operadorBts))];
    const [coincidenciasAeropuerto, coincidenciasOperador] = await Promise.all([
      this.prisma.models.IdentidadAeropuerto.where({ proveedor: 'BTS' })
        .where((i) => i.identificador.in(aeropuertos))
        .select('identificador', 'aeropuertoId')
        .all(),
      this.prisma.models.IdentidadAerolinea.where({ proveedor: 'BTS' })
        .where((i) => i.identificador.in(operadores))
        .select('identificador', 'aerolineaId')
        .all(),
    ]);
    return {
      aeropuertos: new Map(
        coincidenciasAeropuerto.map((i) => [i.identificador, i.aeropuertoId]),
      ),
      operadores: new Map(
        coincidenciasOperador.map((i) => [i.identificador, i.aerolineaId]),
      ),
    };
  }

  /** Registra las identidades de aeropuerto del lote. */
  private async insertarAeropuertos(tx: Transaction, input: string) {
    await tx.execute(
      tx.raw
        .sql`INSERT INTO identidades_aeropuerto(proveedor,identificador,observacion)
        SELECT 'BTS',identificador,jsonb_build_object('codigo',codigo) FROM (
          SELECT DISTINCT ON(identificador) identificador,codigo FROM jsonb_to_recordset(${input}::jsonb) x("origenBts" text,"destinoBts" text,"codigoOrigen" text,"codigoDestino" text)
          CROSS JOIN LATERAL (VALUES(x."origenBts",x."codigoOrigen"),(x."destinoBts",x."codigoDestino")) y(identificador,codigo)
        ) z ON CONFLICT(proveedor,identificador) DO UPDATE SET observacion=EXCLUDED.observacion`
        .affectedCount()
        .build(),
    );
  }

  /** Registra los operadores del lote. */
  private async insertarOperadores(tx: Transaction, input: string) {
    await tx.execute(
      tx.raw
        .sql`INSERT INTO identidades_aerolinea(proveedor,identificador,observacion)
        SELECT DISTINCT ON("operadorBts") 'BTS',"operadorBts",jsonb_build_object('codigo',"codigoOperador") FROM jsonb_to_recordset(${input}::jsonb) x("operadorBts" text,"codigoOperador" text)
        ON CONFLICT(proveedor,identificador) DO UPDATE SET observacion=EXCLUDED.observacion`
        .affectedCount()
        .build(),
    );
  }

  /** Vincula los aeropuertos que tienen un único candidato en el catálogo. */
  private async vincularAeropuertos(tx: Transaction, input: string) {
    await tx.execute(
      tx.raw.sql`WITH candidatos AS (
            SELECT i.identificador, min(a.id) AS entidad
            FROM identidades_aeropuerto i
            JOIN aeropuertos a ON a.iata=i.observacion->>'codigo' AND a.archivado_en IS NULL
            WHERE i.proveedor='BTS' AND i.aeropuerto_id IS NULL AND i.rechazado_en IS NULL
              AND i.identificador IN (
                SELECT y.identificador FROM jsonb_to_recordset(${input}::jsonb) x("origenBts" text,"destinoBts" text)
                CROSS JOIN LATERAL (VALUES(x."origenBts"),(x."destinoBts")) y(identificador)
              )
              AND NOT EXISTS (
                SELECT 1 FROM identidades_aeropuerto j
                WHERE j.proveedor='BTS' AND j.identificador<>i.identificador
                  AND (j.aeropuerto_id=a.id OR j.observacion->>'codigo'=a.iata)
              )
            GROUP BY i.identificador HAVING count(*)=1
          )
          UPDATE identidades_aeropuerto i SET aeropuerto_id=c.entidad
          FROM candidatos c WHERE i.proveedor='BTS' AND i.identificador=c.identificador
            AND i.aeropuerto_id IS NULL`
        .affectedCount()
        .build(),
    );
  }

  /** Vincula los operadores que tienen un único candidato en el catálogo. */
  private async vincularOperadores(tx: Transaction, input: string) {
    await tx.execute(
      tx.raw.sql`WITH candidatos AS (
            SELECT i.identificador, min(a.id) AS entidad
            FROM identidades_aerolinea i
            JOIN aerolineas a ON a.iata=i.observacion->>'codigo' AND a.archivado_en IS NULL AND a.activa IS DISTINCT FROM false
            WHERE i.proveedor='BTS' AND i.aerolinea_id IS NULL AND i.rechazado_en IS NULL
              AND i.identificador IN (
                SELECT x."operadorBts" FROM jsonb_to_recordset(${input}::jsonb) x("operadorBts" text)
              )
              AND NOT EXISTS (
                SELECT 1 FROM identidades_aerolinea j
                WHERE j.proveedor='BTS' AND j.identificador<>i.identificador
                  AND (j.aerolinea_id=a.id OR j.observacion->>'codigo'=i.observacion->>'codigo')
              )
            GROUP BY i.identificador HAVING count(*)=1
          )
          UPDATE identidades_aerolinea i SET aerolinea_id=c.entidad
          FROM candidatos c WHERE i.proveedor='BTS' AND i.identificador=c.identificador AND i.aerolinea_id IS NULL`
        .affectedCount()
        .build(),
    );
  }
}

type ResultadoCorrespondencia = 'resuelto' | 'entidad-invalida' | 'conflicto';

async function resolverOperador(
  tx: Transaction,
  identificador: string,
  entidadId: string,
): Promise<ResultadoCorrespondencia> {
  const aerolinea = await tx.orm.public.Aerolinea.select('id').first({
    id: entidadId,
    archivadoEn: null,
  });
  if (!aerolinea) return 'entidad-invalida';
  const cambio = await tx.orm.public.IdentidadAerolinea.where({
    proveedor: 'BTS',
    identificador,
  })
    .where((i) => or(i.aerolineaId.isNull(), i.aerolineaId.eq(entidadId)))
    .select('identificador')
    .update({ aerolineaId: entidadId, rechazadoEn: null });
  return cambio ? 'resuelto' : 'conflicto';
}

async function resolverAeropuerto(
  tx: Transaction,
  identificador: string,
  entidadId: string,
): Promise<ResultadoCorrespondencia> {
  const aeropuerto = await tx.orm.public.Aeropuerto.select('id')
    .include('identidades', (identidades) =>
      identidades
        .where({ proveedor: 'BTS' })
        .where((i) => i.identificador.neq(identificador))
        .select('identificador')
        .limit(1),
    )
    .first({ id: entidadId, archivadoEn: null });
  if (!aeropuerto) return 'entidad-invalida';
  if (aeropuerto.identidades.length) return 'conflicto';
  const cambio = await tx.orm.public.IdentidadAeropuerto.where({
    proveedor: 'BTS',
    identificador,
  })
    .where((i) => or(i.aeropuertoId.isNull(), i.aeropuertoId.eq(entidadId)))
    .select('identificador')
    .update({ aeropuertoId: entidadId, rechazadoEn: null });
  return cambio ? 'resuelto' : 'conflicto';
}
