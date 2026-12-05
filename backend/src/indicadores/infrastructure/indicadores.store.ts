import { Injectable } from '@nestjs/common';
import type { IndicadorNativo } from '../../adapters/eurocontrol/eurocontrol-workbook.js';
import {
  EUROCONTROL_PRODUCTS,
  type ProductoEurocontrol,
} from '../../adapters/eurocontrol/eurocontrol-source.js';
import { filaDe } from '../../adapters/pipeline-configuration.js';
import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';
import {
  publicarEjecucion,
  SERVICIOS_EUROCONTROL,
} from '../../infrastructure/postgres/servicios.js';
import {
  ahoraUtc,
  timestampToJson,
  ultimoDiaDelMes,
} from '../../infrastructure/postgres/timestamp.js';

interface FiltroIndicadores {
  producto?: ProductoEurocontrol;
  ambito?: string;
  entidad?: string;
  granularidad?: string;
  mes?: string;
  instantaneaId?: string;
  pagina: number;
  limite: number;
}

interface PublicacionInstantanea {
  ejecucionId: string;
  producto: ProductoEurocontrol;
  intento: number;
  checksum: string;
  aviso: string;
  metodologia: string[][];
  total: number;
}

/** Metadatos del libro publicado, guardados en `ejecuciones.resultado`. */
interface ResultadoEurocontrol {
  aviso: string;
  metodologia: string[][];
}

export const PROGRAMACION_EUROCONTROL = '0 4 1 * *';
const ATRIBUCION = 'EUROCONTROL';
const servicioDe = (producto: ProductoEurocontrol) =>
  SERVICIOS_EUROCONTROL[producto];
const productoDe = (servicioId: string) =>
  EUROCONTROL_PRODUCTS.find((p) => SERVICIOS_EUROCONTROL[p] === servicioId);

/**
 * Persistencia EUROCONTROL sobre el núcleo genérico: un servicio por producto,
 * cada instantánea es una ejecución y la vigente se apunta desde `publicaciones`.
 */
@Injectable()
export class IndicadoresStore {
  constructor(private readonly prisma: PrismaService) {}

  async fuentes() {
    const { Servicio, Ejecucion } = this.prisma.models;
    return Promise.all(
      EUROCONTROL_PRODUCTS.map(async (producto) => {
        const servicioId = servicioDe(producto);
        const [servicio, ultima] = await Promise.all([
          Servicio.select('pausado', 'expresionCron').first({ id: servicioId }),
          Ejecucion.where({ servicioId })
            .orderBy([(e) => e.creadoEn.desc(), (e) => e.id.desc()])
            .first(),
        ]);
        return {
          producto,
          pausado: servicio?.pausado ?? true,
          expresionCron: servicio?.expresionCron || PROGRAMACION_EUROCONTROL,
          ultimaEjecucion: ultima && {
            ...ultima,
            proveedor: 'EUROCONTROL' as const,
            iniciadoEn: ultima.iniciadoEn && timestampToJson(ultima.iniciadoEn),
            finalizadoEn:
              ultima.finalizadoEn && timestampToJson(ultima.finalizadoEn),
          },
        };
      }),
    );
  }

  /** Crea el servicio del producto si falta; EUROCONTROL no se siembra. */
  private async asegurarServicio(producto: ProductoEurocontrol) {
    await this.prisma.models.Servicio.createAndCount(
      [
        {
          id: servicioDe(producto),
          nombre: `EUROCONTROL: ${producto}`,
          proveedor: 'EUROCONTROL',
          entidadDestino: 'indicadores',
          descripcion: `Libro XLSX oficial ${producto} de EUROCONTROL.`,
          esSistema: true,
          pausado: true,
          ...filaDe({
            conexion: { producto },
            configuracionProgramacion: {
              expresionCron: PROGRAMACION_EUROCONTROL,
            },
          }),
        },
      ],
      { onConflict: 'skip' },
    );
  }

  async actualizarProgramacion(
    producto: ProductoEurocontrol,
    pausado: boolean,
  ) {
    await this.asegurarServicio(producto);
    await this.prisma.models.Servicio.where({
      id: servicioDe(producto),
    }).update({ pausado, actualizadoEn: ahoraUtc() });
  }

  /** Pausa y cron del producto; sin servicio creado, en pausa. */
  async programacion(producto: ProductoEurocontrol) {
    const servicio = await this.prisma.models.Servicio.select(
      'pausado',
      'expresionCron',
    ).first({ id: servicioDe(producto) });
    return {
      pausado: servicio?.pausado ?? true,
      expresionCron: servicio?.expresionCron || PROGRAMACION_EUROCONTROL,
    };
  }

  /** Página de ejecuciones sin terminar, ordenadas por id y posteriores a `cursor`. */
  ejecucionesPendientes(producto: ProductoEurocontrol, cursor: string) {
    return this.prisma.models.Ejecucion.where({
      servicioId: servicioDe(producto),
    })
      .where((row) => row.estado.in(['pending', 'running']))
      .where((row) => row.id.gt(cursor))
      .select('id')
      .orderBy((row) => row.id.asc())
      .limit(100)
      .all();
  }

  /** Ejecución EUROCONTROL con su producto; null si no existe o es de otro proveedor. */
  async buscarEjecucion(id: string) {
    const job = await this.prisma.models.Ejecucion.first({ id });
    const producto = job && productoDe(job.servicioId);
    return job && producto ? { ...job, producto } : null;
  }

  /** Crea la ejecución pendiente y su evento inicial en una sola transacción. */
  async crearEjecucion(
    producto: ProductoEurocontrol,
    uriFuente: string,
    solicitanteId?: string,
  ) {
    await this.asegurarServicio(producto);
    return this.prisma.db.transaction(async (tx) => {
      const job = await tx.orm.public.Ejecucion.create({
        servicioId: servicioDe(producto),
        estado: 'pending',
        solicitanteId,
        uriFuente,
      });
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: job.id,
        intento: 0,
        nivel: 'info',
        mensaje: 'Ejecución EUROCONTROL solicitada',
      });
      return job;
    });
  }

  async marcarFallida(id: string, mensajeError: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'failed',
      mensajeError,
    });
  }

  async iniciarEjecucion(id: string, intento: number, producto: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'running',
      iniciadoEn: ahoraUtc(),
      finalizadoEn: null,
      intento,
      mensajeError: null,
      filasTotales: 0,
      filasProcesadas: 0,
      filasInsertadas: 0,
      filasDescartadas: 0,
    });
    await this.prisma.models.EventoEjecucion.create({
      ejecucionId: id,
      intento,
      nivel: 'info',
      mensaje: `Inicio EUROCONTROL ${producto}; intento ${intento}`,
    });
  }

  async fallarEjecucion(id: string, intento: number, mensaje: string) {
    await this.prisma.models.Ejecucion.where({ id }).update({
      estado: 'failed',
      finalizadoEn: ahoraUtc(),
      mensajeError: mensaje,
    });
    await this.prisma.models.EventoEjecucion.create({
      ejecucionId: id,
      intento,
      nivel: 'error',
      mensaje: `No se publicó la cobertura parcial: ${mensaje}`,
    });
  }

  /**
   * Prepara la instantánea (la ejecución) para cargarse. Devuelve false si ya
   * está publicada; si no, vacía sus indicadores para que el reintento no los duplique.
   */
  async prepararInstantanea(ejecucionId: string) {
    const { Publicacion, Ejecucion, IndicadorExterno } = this.prisma.models;
    const [publicada, completa] = await Promise.all([
      Publicacion.first({ ejecucionId }),
      Ejecucion.first({ id: ejecucionId, estado: 'completed' }),
    ]);
    if (publicada || completa) return false;
    await IndicadorExterno.where({ ejecucionId }).deleteAndCount();
    return true;
  }

  /** Guarda un lote de indicadores y deja el progreso acumulado en la ejecución. */
  async guardarLote(
    ejecucionId: string,
    filas: IndicadorNativo[],
    procesadas: number,
  ) {
    await this.prisma.models.IndicadorExterno.createAndCount(
      filas.map((fila) => ({ ...fila, ejecucionId })),
    );
    await this.prisma.models.Ejecucion.where({ id: ejecucionId }).update({
      filasTotales: procesadas,
      filasProcesadas: procesadas,
      filasInsertadas: procesadas,
    });
  }

  /** Publica la instantánea y completa la ejecución de forma atómica. */
  publicar(datos: PublicacionInstantanea) {
    const resultado: ResultadoEurocontrol = {
      aviso: datos.aviso,
      metodologia: datos.metodologia,
    };
    return this.prisma.db.transaction(async (tx) => {
      await tx.orm.public.Ejecucion.where({ id: datos.ejecucionId }).update({
        estado: 'completed',
        finalizadoEn: ahoraUtc(),
        checksumFuente: datos.checksum,
        resultado: { ...resultado },
        filasTotales: datos.total,
        filasProcesadas: datos.total,
        filasInsertadas: datos.total,
      });
      await publicarEjecucion(
        tx,
        servicioDe(datos.producto),
        null,
        datos.ejecucionId,
      );
      await tx.orm.public.EventoEjecucion.create({
        ejecucionId: datos.ejecucionId,
        intento: datos.intento,
        nivel: 'success',
        mensaje: `Instantánea completa: ${datos.total} indicadores nativos, 0 descartes`,
      });
    });
  }

  /**
   * Instantáneas a consultar: la vigente de cada producto, o la indicada
   * (cualquier ejecución completa, para revisar históricos).
   */
  private async instantaneasConsultadas(query: FiltroIndicadores) {
    const { Publicacion, Ejecucion } = this.prisma.models;
    const servicios = query.producto
      ? [servicioDe(query.producto)]
      : EUROCONTROL_PRODUCTS.map(servicioDe);
    const ids = query.instantaneaId
      ? [query.instantaneaId]
      : (
          await Publicacion.where((p) => p.servicioId.in(servicios))
            .select('ejecucionId')
            .all()
        ).map((p) => p.ejecucionId);
    if (!ids.length) return [];
    return Ejecucion.where({ estado: 'completed' })
      .where((e) => e.id.in(ids))
      .where((e) => e.servicioId.in(servicios))
      .all();
  }

  async listar(query: FiltroIndicadores) {
    const { ambito, entidad, granularidad, mes } = query;
    const vacio = {
      datos: [],
      total: 0,
      pagina: query.pagina,
      limite: query.limite,
    };
    if (mes?.startsWith('0000-')) return vacio;

    const instantaneas = await this.instantaneasConsultadas(query);
    if (!instantaneas.length) return vacio;

    const porId = new Map(instantaneas.map((i) => [i.id, i]));
    let filtrados = this.prisma.models.IndicadorExterno.where({
      ...(ambito && { ambito }),
      ...(entidad && { entidad }),
      ...(granularidad && { granularidad }),
    }).where((i) => i.ejecucionId.in([...porId.keys()]));
    if (mes) {
      const desde = mes + '-01';
      filtrados = filtrados
        .where((i) => i.hasta.gte(desde))
        .where((i) => i.hasta.lte(ultimoDiaDelMes(desde)));
    }

    const [pagina, { total }] = await Promise.all([
      filtrados
        .orderBy([
          (i) => i.hasta.desc(),
          (i) => i.ambito.asc(),
          (i) => i.entidad.asc(),
          (i) => i.granularidad.asc(),
          (i) => i.ejecucionId.asc(),
        ])
        .offset((query.pagina - 1) * query.limite)
        .limit(query.limite)
        .all(),
      filtrados.aggregate((i) => ({ total: i.count() })),
    ]);
    return {
      total,
      pagina: query.pagina,
      limite: query.limite,
      datos: pagina.map(({ ejecucionId, ...indicador }) => {
        const instantanea = porId.get(ejecucionId)!;
        const resultado = instantanea.resultado as ResultadoEurocontrol | null;
        return {
          ...indicador,
          instantaneaId: ejecucionId,
          producto: productoDe(instantanea.servicioId),
          fuente: 'EUROCONTROL',
          atribucion: ATRIBUCION,
          aviso: resultado?.aviso ?? '',
          metodologia: resultado?.metodologia ?? [],
          uri: instantanea.uriFuente,
          actualizadoEn: timestampToJson(
            instantanea.finalizadoEn ?? instantanea.creadoEn,
          ),
        };
      }),
    };
  }

  /** Instantáneas completas (publicadas alguna vez), de la más reciente a la más antigua. */
  async instantaneas(query: FiltroIndicadores) {
    const servicios = query.producto
      ? [servicioDe(query.producto)]
      : EUROCONTROL_PRODUCTS.map(servicioDe);
    const completas = this.prisma.models.Ejecucion.where({
      estado: 'completed',
    }).where((e) => e.servicioId.in(servicios));
    const [pagina, { total }] = await Promise.all([
      completas
        .select(
          'id',
          'servicioId',
          'finalizadoEn',
          'creadoEn',
          'checksumFuente',
        )
        .orderBy([(e) => e.finalizadoEn.desc(), (e) => e.id.desc()])
        .offset((query.pagina - 1) * query.limite)
        .limit(query.limite)
        .all(),
      completas.aggregate((e) => ({ total: e.count() })),
    ]);
    return {
      total,
      pagina: query.pagina,
      limite: query.limite,
      datos: pagina.map((fila) => ({
        id: fila.id,
        producto: productoDe(fila.servicioId),
        checksum: fila.checksumFuente,
        ejecucionId: fila.id,
        actualizadoEn: timestampToJson(fila.finalizadoEn ?? fila.creadoEn),
      })),
    };
  }
}
