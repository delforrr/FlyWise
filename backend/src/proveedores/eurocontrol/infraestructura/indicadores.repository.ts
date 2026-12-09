import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { Injectable } from '@nestjs/common';
import type { IndicadorNativo } from '../adaptador/libro-eurocontrol.js';
import {
  EUROCONTROL_PRODUCTS,
  type ProductoEurocontrol,
} from '../adaptador/fuente-eurocontrol.js';
import { instantaneasADepurar } from '../aplicacion/retencion.js';
import { filaDe } from '../../../ingesta/aplicacion/configuracion-proceso.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { publicarEjecucion } from '../../../ingesta/servicios/servicios.js';
import { SERVICIOS_EUROCONTROL } from '../../../ingesta/servicios/servicios.constants.js';
import {
  ahoraUtc,
  timestampToJson,
  ultimoDiaDelMes,
} from '../../../infraestructura/postgres/timestamp.js';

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

const PROGRAMACION_EUROCONTROL = '0 4 1 * *';
const ATRIBUCION = 'EUROCONTROL';
const nombreDe = (producto: ProductoEurocontrol) => `EUROCONTROL: ${producto}`;
/** Campos editables de la programación y la identidad de un producto. */
export interface CambiosFuenteEurocontrol {
  nombre?: string;
  pausado?: boolean;
  expresionCron?: string;
  zonaHoraria?: string;
}
export const servicioDe = (producto: ProductoEurocontrol) =>
  SERVICIOS_EUROCONTROL[producto];
export const productoDe = (servicioId: string) =>
  EUROCONTROL_PRODUCTS.find((p) => SERVICIOS_EUROCONTROL[p] === servicioId);

/**
 * Persistencia EUROCONTROL sobre el núcleo genérico: un servicio por producto,
 * cada instantánea es una ejecución y la vigente se apunta desde `publicaciones`.
 */
@Injectable()
export class IndicadoresRepository {
  constructor(private readonly prisma: PrismaService) {}

  async fuentes() {
    const { Ejecucion } = this.prisma.models;
    return Promise.all(
      EUROCONTROL_PRODUCTS.map(async (producto) => {
        const [fuente, ultima] = await Promise.all([
          this.fuente(producto),
          Ejecucion.where({ servicioId: servicioDe(producto) })
            .orderBy([(e) => e.creadoEn.desc(), (e) => e.id.desc()])
            .first(),
        ]);
        return {
          producto,
          ...fuente,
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
  async asegurarServicio(producto: ProductoEurocontrol) {
    await this.prisma.models.Servicio.createAndCount(
      [
        {
          id: servicioDe(producto),
          nombre: nombreDe(producto),
          slug: `eurocontrol-${producto}`,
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
    cambios: CambiosFuenteEurocontrol,
  ) {
    await this.asegurarServicio(producto);
    const datos = Object.fromEntries(
      Object.entries(cambios).filter(([, valor]) => valor !== undefined),
    );
    await this.prisma.models.Servicio.where({
      id: servicioDe(producto),
    }).update({ ...datos, actualizadoEn: ahoraUtc() });
  }

  /** Identidad y programación del producto; sin servicio creado, en pausa. */
  async fuente(producto: ProductoEurocontrol) {
    const servicio = await this.prisma.models.Servicio.select(
      'nombre',
      'pausado',
      'expresionCron',
      'zonaHoraria',
    ).first({ id: servicioDe(producto) });
    return {
      nombre: servicio?.nombre ?? nombreDe(producto),
      pausado: servicio?.pausado ?? true,
      expresionCron: servicio?.expresionCron || PROGRAMACION_EUROCONTROL,
      zonaHoraria: servicio?.zonaHoraria ?? 'UTC',
    };
  }

  /** Pausa, cron y zona del producto. */
  programacion(producto: ProductoEurocontrol) {
    return this.fuente(producto);
  }

  /** Ejecución EUROCONTROL con su producto; null si no existe o es de otro proveedor. */
  async buscarEjecucion(id: string) {
    const job = await this.prisma.models.Ejecucion.first({ id });
    const producto = job && productoDe(job.servicioId);
    return job && producto ? { ...job, producto } : null;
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

  /** Borra las filas de las instantáneas fuera de la retención; su historial queda. */
  async depurar(producto: ProductoEurocontrol, vigente: string) {
    const conservadas = await this.conDatos([servicioDe(producto)]);
    const ids = instantaneasADepurar(
      conservadas.map((fila) => fila.id),
      vigente,
    );
    for (const id of ids)
      await this.prisma.db.transaction(async (tx) => {
        await tx.orm.public.IndicadorExterno.where({
          ejecucionId: id,
        }).deleteAndCount();
        const { resultado } = conservadas.find((fila) => fila.id === id)!;
        await tx.orm.public.Ejecucion.where({ id }).update({
          resultado: { ...(resultado as object), depurada: true },
        });
      });
    return ids.length;
  }

  /** Instantáneas completas que conservan sus filas, de la más reciente a la más antigua. */
  private async conDatos(servicios: string[]) {
    const completas = await this.prisma.models.Ejecucion.where({
      estado: 'completed',
    })
      .where((e) => e.servicioId.in(servicios))
      .select(
        'id',
        'servicioId',
        'finalizadoEn',
        'creadoEn',
        'checksumFuente',
        'resultado',
      )
      .orderBy([(e) => e.finalizadoEn.desc(), (e) => e.id.desc()])
      .all();
    return completas.filter(
      (fila) => !(fila.resultado as { depurada?: boolean } | null)?.depurada,
    );
  }

  /** Aeropuertos de las publicaciones vigentes que el catálogo no reconoce. */
  async sinCorrespondencia() {
    const publicadas = await this.prisma.models.Publicacion.where((p) =>
      p.servicioId.in(EUROCONTROL_PRODUCTS.map(servicioDe)),
    )
      .select('ejecucionId')
      .all();
    if (!publicadas.length) return [];
    const { db } = this.prisma;
    const entidades = await db.query(
      db.sql.public.indicadores_externos
        .select('entidad', 'nombre')
        .where((i, sql) =>
          sql.and(
            sql.eq(i.ambito, 'AIRPORT'),
            sql.in(
              i.ejecucion_id,
              publicadas.map((p) => p.ejecucionId),
            ),
          ),
        )
        .groupBy('entidad', 'nombre')
        .orderBy('entidad')
        .build(),
    );
    if (!entidades.length) return [];
    const conocidos = await this.prisma.models.Aeropuerto.where({
      archivadoEn: null,
    })
      .where((a) => a.icao.in(entidades.map((e) => e.entidad)))
      .select('icao')
      .all();
    const codigos = new Set(conocidos.map((a) => a.icao));
    return entidades
      .filter((e) => !codigos.has(e.entidad))
      .map((e) => ({ codigo: e.entidad, nombre: e.nombre }));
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
        .offset(desplazamiento(query))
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

  /** Instantáneas consultables, de la más reciente a la más antigua. */
  async instantaneas(query: FiltroIndicadores) {
    const servicios = query.producto
      ? [servicioDe(query.producto)]
      : EUROCONTROL_PRODUCTS.map(servicioDe);
    const completas = await this.conDatos(servicios);
    const desde = desplazamiento(query);
    return {
      total: completas.length,
      pagina: query.pagina,
      limite: query.limite,
      datos: completas.slice(desde, desde + query.limite).map((fila) => ({
        id: fila.id,
        producto: productoDe(fila.servicioId),
        checksum: fila.checksumFuente,
        ejecucionId: fila.id,
        actualizadoEn: timestampToJson(fila.finalizadoEn ?? fila.creadoEn),
      })),
    };
  }
}
