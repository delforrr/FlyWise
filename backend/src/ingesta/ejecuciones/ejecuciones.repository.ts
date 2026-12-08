import { Injectable } from '@nestjs/common';
import { avisarCambio } from '../../infraestructura/cache/cambios-publicados.js';
import { bloquear } from '../../infraestructura/postgres/bloqueo-transaccional.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import type {
  EstadoEjecucion,
  FalloIntento,
  InicioIntento,
  RegistroIntentos,
} from '../aplicacion/ciclo-ejecucion.js';
import {
  MAX_MUESTRAS_DESCARTADAS,
  recortarMuestra,
} from '../aplicacion/descartes.js';

/** Tamaño de página de los barridos de ejecuciones. */
export const PAGINA_EJECUCIONES = 100;
const EJECUCIONES_RECIENTES = 20;

export type NivelEvento = 'info' | 'warn' | 'success' | 'error';

export interface MuestraNueva {
  ejecucionId: string;
  intento: number;
  numeroFila: number;
  campo?: string | null;
  motivo: string;
  muestraOriginal: string;
}

type EjecucionNueva = Parameters<
  Transaction['orm']['public']['Ejecucion']['create']
>[0];

/** Ejecución `ready` que se promueve: devuelve el mensaje del evento de éxito. */
type Promocion = (
  tx: Transaction,
  registro: NonNullable<
    Awaited<ReturnType<Transaction['orm']['public']['Ejecucion']['first']>>
  >,
) => Promise<string>;

/** Persistencia del ciclo de vida de las ejecuciones, común a todas las fuentes. */
@Injectable()
export class EjecucionesRepository implements RegistroIntentos<Transaction> {
  constructor(private readonly prisma: PrismaService) {}

  buscar(id: string) {
    return this.prisma.models.Ejecucion.first({ id });
  }

  buscarOFallar(id: string) {
    return this.prisma.models.Ejecucion.firstOrThrow({ id });
  }

  /** Crea la ejecución y, si se indica, su evento inicial en la misma transacción. */
  crear(datos: EjecucionNueva, evento?: string) {
    return this.prisma.db.transaction(async (tx) => {
      const ejecucion = await tx.orm.public.Ejecucion.create(datos);
      if (evento)
        await this.anotar(tx, {
          ejecucionId: ejecucion.id,
          intento: 0,
          nivel: 'info',
          mensaje: evento,
        });
      return ejecucion;
    });
  }

  iniciar({
    ejecucionId,
    intento,
    desde,
    cambios,
    evento,
    antes,
    despues,
  }: InicioIntento<Transaction>) {
    return this.prisma.db.transaction(async (tx) => {
      await antes?.(tx);
      const reservada = await tx.orm.public.Ejecucion.where({
        id: ejecucionId,
        estado: desde.estado,
        intento: desde.intento,
      }).update({
        estado: 'running',
        intento,
        iniciadoEn: ahoraUtc(),
        finalizadoEn: null,
        mensajeError: null,
        ...cambios,
      });
      if (!reservada) return false;
      await despues?.(tx);
      if (evento)
        await this.anotar(tx, {
          ejecucionId: ejecucionId,
          intento: intento,
          nivel: 'info',
          mensaje: evento,
        });
      return true;
    });
  }

  /** Estado, error y evento del fallo se confirman juntos. */
  fallar({
    ejecucionId,
    intento,
    desde,
    reintenta,
    mensaje,
    evento = mensaje,
    cambios,
    despues,
  }: FalloIntento<Transaction>) {
    return this.prisma.db.transaction(async (tx) => {
      const fallida = await tx.orm.public.Ejecucion.where({
        id: ejecucionId,
        intento,
      })
        .where((fila) => fila.estado.in(desde))
        .update({
          ...(!reintenta && {
            estado: 'failed' as const,
            finalizadoEn: ahoraUtc(),
          }),
          mensajeError: mensaje,
          ...cambios,
        });
      if (!fallida) return false;
      await despues?.(tx);
      await this.anotar(tx, {
        ejecucionId: ejecucionId,
        intento: intento,
        nivel: 'error',
        mensaje: evento,
      });
      return true;
    });
  }

  /** Completa el intento en curso; false si fue reemplazado. */
  completar(ejecucionId: string, intento: number, evento: string) {
    return this.prisma.db.transaction(async (tx) => {
      const completada = await tx.orm.public.Ejecucion.where({
        id: ejecucionId,
        intento,
        estado: 'running',
      }).update({ estado: 'completed', finalizadoEn: ahoraUtc() });
      if (!completada) return false;
      await this.anotar(tx, {
        ejecucionId: ejecucionId,
        intento: intento,
        nivel: 'success',
        mensaje: evento,
      });
      return true;
    });
  }

  /**
   * Promueve una ejecución `ready` con las métricas bloqueadas y avisa a la caché
   * después del commit.
   */
  async publicarLista(
    ejecucionId: string,
    intento: number,
    promover: Promocion,
  ) {
    await this.prisma.db.transaction(async (tx) => {
      await bloquear(tx, 'metricas');
      const registro = await tx.orm.public.Ejecucion.where({
        id: ejecucionId,
        intento,
        estado: 'ready',
      })
        .forUpdate()
        .first();
      if (!registro) return;
      const mensaje = await promover(tx, registro);
      await tx.orm.public.Ejecucion.where({ id: ejecucionId }).update({
        estado: 'completed',
        mensajeError: null,
        finalizadoEn: ahoraUtc(),
      });
      await this.anotar(tx, {
        ejecucionId: ejecucionId,
        intento: intento,
        nivel: 'success',
        mensaje: mensaje,
      });
    });
    await avisarCambio('metricas');
  }

  /** La promoción falló: la ejecución sigue `ready` para que se reintente. */
  async anotarPublicacionPendiente(
    ejecucionId: string,
    intento: number,
    mensajeError: string,
  ) {
    await this.prisma.models.Ejecucion.where({
      id: ejecucionId,
      intento,
      estado: 'ready',
    }).update({ mensajeError });
  }

  /** Marca fallida una ejecución que nunca llegó a la cola. */
  async marcarNoEncolada(id: string, mensajeError: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'failed',
      mensajeError,
    });
  }

  async registrarEvento(
    ejecucionId: string,
    intento: number,
    nivel: NivelEvento,
    mensaje: string,
  ) {
    await this.prisma.models.EventoEjecucion.create({
      ejecucionId,
      intento,
      nivel,
      mensaje,
    });
  }

  async registrarMuestra(muestra: MuestraNueva) {
    await this.prisma.models.MuestraDescartada.create({
      ...muestra,
      muestraOriginal: recortarMuestra(muestra.muestraOriginal),
    });
  }

  muestras(ejecucionId: string, intento: number) {
    return this.prisma.models.MuestraDescartada.where({ ejecucionId, intento })
      .orderBy((fila) => fila.numeroFila.asc())
      .limit(MAX_MUESTRAS_DESCARTADAS)
      .all();
  }

  /** Página de ejecuciones de esos servicios, ordenada por id y posterior a `cursor`. */
  pagina(servicios: string[], estados: EstadoEjecucion[], cursor: string) {
    return this.prisma.models.Ejecucion.where((fila) =>
      fila.servicioId.in(servicios),
    )
      .where((fila) => fila.estado.in(estados))
      .where((fila) => fila.id.gt(cursor))
      .orderBy((fila) => fila.id.asc())
      .limit(PAGINA_EJECUCIONES)
      .all();
  }

  /** Últimas ejecuciones de esos servicios, sin los disparos omitidos. */
  recientes(servicios: string[]) {
    return this.prisma.models.Ejecucion.where((fila) =>
      fila.servicioId.in(servicios),
    )
      .where((fila) => fila.estado.neq('omitted'))
      .orderBy((fila) => fila.creadoEn.desc())
      .limit(EJECUCIONES_RECIENTES)
      .all();
  }

  /** Ejecuciones cuyos datos son los publicados hoy en esos servicios. */
  async vigentes(servicios: string[]) {
    const filas = await this.prisma.models.Publicacion.where((p) =>
      p.servicioId.in(servicios),
    )
      .select('ejecucionId', 'periodo')
      .all();
    return {
      ids: new Set(filas.map((fila) => fila.ejecucionId)),
      periodos: filas.flatMap((fila) => fila.periodo ?? []).sort(),
    };
  }

  private async anotar(tx: Transaction, evento: EventoNuevo) {
    await tx.orm.public.EventoEjecucion.create(evento);
  }
}

interface EventoNuevo {
  ejecucionId: string;
  intento: number;
  nivel: NivelEvento;
  mensaje: string;
}

export type Ejecucion = Awaited<
  ReturnType<EjecucionesRepository['pagina']>
>[number];
