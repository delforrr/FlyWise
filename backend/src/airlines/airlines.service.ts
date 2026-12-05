import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import { escaparLike } from '../infrastructure/postgres/escape-like.js';
import { ConsultaCatalogoDto } from '../common/dto/consulta-catalogo.dto.js';
import {
  escribirCatalogo,
  proteccionManual,
} from '../catalogos/catalog-state.js';
import {
  CrearAerolineaDto,
  EditarAerolineaDto,
} from './dto/administrar-aerolinea.dto.js';
import { and, or } from '@prisma/orm-postgres/orm-client';
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { QueryAirlinesDto } from './dto/query-airlines.dto.js';

/** Agrega el nombre del país normalizado (`pais`) que expone la API de aerolíneas. */
async function conNombrePais<T extends { paisId: string | null }>(
  paises: PrismaService['models']['Pais'],
  filas: T[],
) {
  const ids = [...new Set(filas.flatMap((f) => (f.paisId ? [f.paisId] : [])))];
  const nombres = new Map(
    ids.length
      ? (
          await paises
            .where((p) => p.id.in(ids))
            .select('id', 'nombre')
            .all()
        ).map((p) => [p.id, p.nombre])
      : [],
  );
  return filas.map((fila) => ({
    ...fila,
    pais: (fila.paisId && nombres.get(fila.paisId)) || null,
  }));
}

@Injectable()
export class AirlinesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll({ q, page = 1, limit = 20 }: QueryAirlinesDto) {
    const term = q?.trim();
    const { db } = this.prisma;
    const aerolineas = db.sql.public.aerolineas
      .select()
      .where((a, sql) =>
        sql.and(
          sql.eq(a.archivado_en, null),
          ...(term
            ? [
                sql.or(
                  sql.eq(a.iata, term.toUpperCase()),
                  sql.eq(a.icao, term.toUpperCase()),
                  sql.ilike(a.nombre, `%${escaparLike(term)}%`),
                ),
              ]
            : []),
        ),
      );
    const [filas, [{ total }]] = await Promise.all([
      db.query(
        aerolineas
          .select((a) => ({
            id: a.id,
            nombre: a.nombre,
            iata: a.iata,
            icao: a.icao,
            paisId: a.pais_id,
            activa: a.activa,
            archivadoEn: a.archivado_en,
            protegidoManualmente: a.protegido_manualmente,
          }))
          .orderBy('activa', { direction: 'desc', nulls: 'last' })
          .orderBy('nombre')
          .orderBy('id')
          .offset((page - 1) * limit)
          .limit(limit)
          .build(),
      ),
      db.query(aerolineas.select('total', (_a, sql) => sql.count()).build()),
    ]);
    // Mismo envelope que el resto de los listados paginados.
    return {
      datos: await conNombrePais(this.prisma.models.Pais, filas),
      total,
      pagina: page,
      limite: limit,
    };
  }

  async findByCode(code: string) {
    const upperCode = code.trim().toUpperCase();
    const aerolineas = await this.prisma.models.Aerolinea.where({
      archivadoEn: null,
    })
      .where((aerolinea) =>
        or(aerolinea.iata.eq(upperCode), aerolinea.icao.eq(upperCode)),
      )
      .include('ofertas', (rutas) =>
        rutas
          .where((r) =>
            and(
              r.archivadoEn.isNull(),
              r.ruta.some((conexion) =>
                and(
                  conexion.archivadoEn.isNull(),
                  conexion.origen.some({ archivadoEn: null }),
                  conexion.destino.some({ archivadoEn: null }),
                ),
              ),
            ),
          )
          .limit(20)
          .include('ruta', (ruta) => ruta.include('origen').include('destino')),
      )
      .limit(2)
      .all();
    if (aerolineas.length > 1)
      throw new ConflictException(
        'Código ambiguo; seleccione la entidad por su identidad interna',
      );
    const [aerolinea] = aerolineas;
    if (!aerolinea)
      throw new NotFoundException(
        `Aerolínea con código ${upperCode} no encontrada`,
      );
    return aerolinea;
  }

  async listarAdmin(consulta: ConsultaCatalogoDto) {
    let query = this.prisma.models.Aerolinea;
    if (consulta.estado === 'vigentes')
      query = query.where({ archivadoEn: null });
    if (consulta.estado === 'archivados')
      query = query.where((a) => a.archivadoEn.isNotNull());
    if (consulta.busqueda) {
      const patron = `%${escaparLike(consulta.busqueda)}%`;
      query = query.where((a) =>
        or(a.nombre.ilike(patron), a.iata.ilike(patron), a.icao.ilike(patron)),
      );
    }
    const [datos, resumen] = await Promise.all([
      query
        .orderBy([(a) => a.nombre.asc(), (a) => a.id.asc()])
        .offset((consulta.pagina - 1) * consulta.limite)
        .limit(consulta.limite)
        .all(),
      query.aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      datos: await conNombrePais(this.prisma.models.Pais, datos),
      total: Number(resumen.total),
      pagina: consulta.pagina,
      limite: consulta.limite,
    };
  }

  async detalleAdmin(id: string) {
    const registro = await this.prisma.models.Aerolinea.first({ id });
    if (!registro) throw new NotFoundException('La aerolínea no existe');
    const [conPais] = await conNombrePais(this.prisma.models.Pais, [registro]);
    return conPais;
  }

  crearAdmin(datos: CrearAerolineaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const pais = datos.paisId
        ? await tx.orm.public.Pais.first({ id: datos.paisId })
        : null;
      if (datos.paisId && !pais)
        throw new NotFoundException('El país no existe');
      const creada = await tx.orm.public.Aerolinea.create({
        ...datos,
        protegidoManualmente: true,
      });
      return { ...creada, pais: pais?.nombre ?? null };
    });
  }

  editarAdmin(id: string, datos: EditarAerolineaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aerolinea.first({ id });
      if (!actual) throw new NotFoundException('La aerolínea no existe');
      if (actual.archivadoEn)
        throw new ConflictException('La aerolínea está archivada');
      const { protegidoManualmente, ...cambios } = datos;
      const pais = datos.paisId
        ? await tx.orm.public.Pais.first({ id: datos.paisId })
        : null;
      if (datos.paisId && !pais)
        throw new NotFoundException('El país no existe');
      const editada = await tx.orm.public.Aerolinea.where({ id }).update({
        ...cambios,
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
      if (!editada) return editada;
      const [conPais] = await conNombrePais(tx.orm.public.Pais, [editada]);
      return conPais;
    });
  }

  async archivarAdmin(id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aerolinea.first({ id });
      if (!actual) throw new NotFoundException('La aerolínea no existe');
      if (actual.archivadoEn) return;
      await tx.orm.public.Aerolinea.where({ id }).update({
        archivadoEn: ahoraUtc(),
      });
    });
  }
}
