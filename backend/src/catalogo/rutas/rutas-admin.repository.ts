import { or } from '@prisma/orm-postgres/orm-client';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { desplazamiento } from '../../common/utilidades/paginacion.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { escaparLike } from '../../infraestructura/postgres/escape-like.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import {
  escribirCatalogo,
  proteccionManual,
} from '../compartido/escritura-catalogo.js';
import { extremosDistintos } from '../dominio/ruta.js';
import type {
  ConsultaRutasAdminDto,
  CrearOfertaRutaDto,
  CrearRutaDto,
  EditarOfertaRutaDto,
  EditarRutaDto,
} from './dto/administrar-ruta.dto.js';

function rutasConDetalle(prisma: PrismaService) {
  return prisma.models.Ruta.include('origen')
    .include('destino')
    .include('ofertas', (ofertas) => ofertas.include('aerolinea'));
}

/** Filtra el listado por estado de archivo, presencia de ofertas y texto libre. */
function filtrarListado(
  base: ReturnType<typeof rutasConDetalle>,
  consulta: ConsultaRutasAdminDto,
) {
  let query = base;
  if (consulta.estado === 'vigentes')
    query = query.where({ archivadoEn: null });
  if (consulta.estado === 'archivados')
    query = query.where((r) => r.archivadoEn.isNotNull());
  if (consulta.ofertas === 'sin') query = query.where((r) => r.ofertas.none());
  if (consulta.ofertas === 'con') query = query.where((r) => r.ofertas.some());
  if (!consulta.busqueda) return query;
  const patron = `%${escaparLike(consulta.busqueda)}%`;
  return query.where((r) =>
    or(
      r.id.ilike(patron),
      r.origen.some((a) => or(a.nombre.ilike(patron), a.iata.ilike(patron))),
      r.destino.some((a) => or(a.nombre.ilike(patron), a.iata.ilike(patron))),
    ),
  );
}

async function exigirAerolineaVigente(
  tx: Transaction,
  aerolineaId?: string | null,
) {
  if (!aerolineaId) return;
  const aerolinea = await tx.orm.public.Aerolinea.first({
    id: aerolineaId,
    archivadoEn: null,
  });
  if (!aerolinea)
    throw new NotFoundException(
      'La aerolínea debe existir y estar sin archivar',
    );
}

async function validarReferencias(
  tx: Transaction,
  { origenId, destinoId }: { origenId: string; destinoId: string },
  aerolineaId?: string | null,
) {
  if (!extremosDistintos(origenId, destinoId))
    throw new BadRequestException('El origen y el destino deben ser distintos');
  const aeropuertos = await tx.orm.public.Aeropuerto.where((a) =>
    or(a.id.eq(origenId), a.id.eq(destinoId)),
  )
    .where({ archivadoEn: null })
    .all();
  if (aeropuertos.length !== 2)
    throw new NotFoundException(
      'Los aeropuertos deben existir y estar sin archivar',
    );
  await exigirAerolineaVigente(tx, aerolineaId);
}

/** Los extremos de una ruta con ofertas no cambian: las ofertas dependen de ellos. */
async function exigirExtremosEditables(
  tx: Transaction,
  actual: { id: string; origenId: string; destinoId: string },
  datos: EditarRutaDto,
) {
  const cambiaExtremos =
    (datos.origenId !== undefined && datos.origenId !== actual.origenId) ||
    (datos.destinoId !== undefined && datos.destinoId !== actual.destinoId);
  if (
    cambiaExtremos &&
    (await tx.orm.public.OfertaRuta.first({ rutaId: actual.id }))
  )
    throw new ConflictException(
      'Los aeropuertos de una ruta con ofertas no pueden modificarse',
    );
}

async function rutaVigente(tx: Transaction, rutaId: string) {
  const ruta = await tx.orm.public.Ruta.first({ id: rutaId });
  if (!ruta) throw new NotFoundException('La ruta no existe');
  if (ruta.archivadoEn) throw new ConflictException('La ruta está archivada');
  await validarReferencias(tx, ruta);
  return ruta;
}

/**
 * Lecturas y escrituras administrativas de rutas y ofertas. Las validaciones de las escrituras
 * (extremos, aerolínea vigente, archivado) corren dentro de la transacción bajo el bloqueo del
 * catálogo: separarlas permitiría carreras con el ETL. Por eso lanza las excepciones HTTP,
 * igual que `escribirCatalogo`.
 */
@Injectable()
export class RutasAdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar(consulta: ConsultaRutasAdminDto) {
    const query = filtrarListado(rutasConDetalle(this.prisma), consulta);
    const [datos, resumen] = await Promise.all([
      query
        .orderBy((r) => r.id.asc())
        .offset(desplazamiento(consulta))
        .limit(consulta.limite)
        .all(),
      query.aggregate((r) => ({ total: r.count() })),
    ]);
    return { datos, total: Number(resumen.total) };
  }

  buscar(id: string) {
    return rutasConDetalle(this.prisma).first({ id });
  }

  crear(datos: CrearRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await validarReferencias(tx, datos);
      return tx.orm.public.Ruta.create({
        ...datos,
        protegidoManualmente: true,
      });
    });
  }

  editar(id: string, datos: EditarRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Ruta.first({ id });
      if (!actual) throw new NotFoundException('La ruta no existe');
      if (actual.archivadoEn)
        throw new ConflictException('La ruta está archivada');
      await exigirExtremosEditables(tx, actual, datos);
      const { protegidoManualmente, ...cambios } = datos;
      if (Object.keys(cambios).length)
        await validarReferencias(tx, { ...actual, ...cambios });
      return tx.orm.public.Ruta.where({ id }).update({
        ...cambios,
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
    });
  }

  async archivar(id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Ruta.first({ id });
      if (!actual) throw new NotFoundException('La ruta no existe');
      if (actual.archivadoEn) return;
      await tx.orm.public.Ruta.where({ id }).update({
        archivadoEn: ahoraUtc(),
      });
    });
  }

  crearOferta(rutaId: string, datos: CrearOfertaRutaDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await rutaVigente(tx, rutaId);
      await exigirAerolineaVigente(tx, datos.aerolineaId);
      return tx.orm.public.OfertaRuta.create({
        ...datos,
        rutaId,
        protegidoManualmente: true,
      });
    });
  }

  editarOferta(
    ids: { rutaId: string; id: string },
    datos: EditarOfertaRutaDto,
  ) {
    const { rutaId, id } = ids;
    return escribirCatalogo(this.prisma.db, async (tx) => {
      await rutaVigente(tx, rutaId);
      const actual = await tx.orm.public.OfertaRuta.first({ id, rutaId });
      if (!actual)
        throw new NotFoundException('La oferta no existe en esta ruta');
      if (actual.archivadoEn)
        throw new ConflictException('La oferta está archivada');
      await exigirAerolineaVigente(tx, datos.aerolineaId);
      const { protegidoManualmente, ...cambios } = datos;
      return tx.orm.public.OfertaRuta.where({ id, rutaId }).update({
        ...cambios,
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
    });
  }

  async archivarOferta(rutaId: string, id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.OfertaRuta.first({ id, rutaId });
      if (!actual)
        throw new NotFoundException('La oferta no existe en esta ruta');
      if (!actual.archivadoEn)
        await tx.orm.public.OfertaRuta.where({ id, rutaId }).update({
          archivadoEn: ahoraUtc(),
        });
    });
  }
}
