import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { escribirCatalogo } from '../../../catalogo/compartido/escritura-catalogo.js';
import { desplazamiento } from '../../../common/utilidades/paginacion.js';
import { escaparLike } from '../../../infraestructura/postgres/escape-like.js';
import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../../infraestructura/postgres/timestamp.js';
import type { CatalogRecord } from '../adaptador/catalogo.js';
import type { ConsultaIdentidadesDto } from '../dto/identidades.dto.js';
import { storeOurAirportsBatch } from './ourairports.repository.js';

/** Identidad de aeropuerto de OurAirports, por fuente e identificador. */
interface ClaveIdentidad {
  fuente: 'OurAirports';
  identificador: string;
}

/**
 * Correspondencias de aeropuertos de OurAirports. Las escrituras validan dentro de la transacción
 * de `escribirCatalogo` (bajo el bloqueo del catálogo), así que lanzan las excepciones HTTP aquí
 * en lugar de devolver un resultado: una validación fuera de la transacción competiría con otra
 * escritura del catálogo.
 */
@Injectable()
export class IdentidadesOurAirportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Identidades sin aeropuerto, pendientes o rechazadas, con búsqueda por identificador. */
  async pendientes(query: ConsultaIdentidadesDto) {
    let rows = this.prisma.models.IdentidadAeropuerto.where({
      aeropuertoId: null,
      proveedor: 'OurAirports',
    });
    rows = query.rechazadas
      ? rows.where((i) => i.rechazadoEn.isNotNull())
      : rows.where({ rechazadoEn: null });
    const { busqueda } = query;
    if (busqueda)
      rows = rows.where((i) =>
        i.identificador.ilike(`%${escaparLike(busqueda)}%`),
      );
    const [datos, { total }] = await Promise.all([
      rows
        .orderBy((i) => i.identificador.asc())
        .offset(desplazamiento(query))
        .limit(query.limite)
        .all(),
      rows.aggregate((i) => ({ total: i.count() })),
    ]);
    return { datos, total };
  }

  /** Rechaza todas las pendientes de una vez y devuelve cuántas rechazó. */
  rechazarTodas() {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const pendientes = tx.orm.public.IdentidadAeropuerto.where({
        proveedor: 'OurAirports',
        aeropuertoId: null,
        rechazadoEn: null,
      });
      return await pendientes.updateAndCount({ rechazadoEn: ahoraUtc() });
    });
  }

  cambiarRechazo(
    { fuente: proveedor, identificador }: ClaveIdentidad,
    rechazado: boolean,
  ) {
    const params = { proveedor, identificador };
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const identidad = await tx.orm.public.IdentidadAeropuerto.first(params);
      if (!identidad) throw new NotFoundException('Identidad no encontrada');
      if (identidad.aeropuertoId)
        throw new BadRequestException('La identidad ya está vinculada');
      if (Boolean(identidad.rechazadoEn) === rechazado) return identidad;
      return tx.orm.public.IdentidadAeropuerto.where(params).update({
        rechazadoEn: rechazado ? ahoraUtc() : null,
      });
    });
  }

  /** Vincula una identidad pendiente con un aeropuerto y reaplica su observación. */
  resolver(
    { fuente: proveedor, identificador }: ClaveIdentidad,
    aeropuertoId: string,
  ) {
    const params = { proveedor, identificador };
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const identity = await tx.orm.public.IdentidadAeropuerto.first(params);
      if (!identity) throw new NotFoundException('Identidad no encontrada');
      const airport = await tx.orm.public.Aeropuerto.first({
        id: aeropuertoId,
        archivadoEn: null,
      });
      if (!airport)
        throw new BadRequestException('Aeropuerto inexistente o archivado');
      if (identity.aeropuertoId && identity.aeropuertoId !== airport.id)
        throw new BadRequestException('La identidad ya está resuelta');
      if (identity.aeropuertoId === airport.id) return identity;
      await tx.orm.public.IdentidadAeropuerto.where(params).update({
        aeropuertoId: airport.id,
        rechazadoEn: null,
      });
      await storeOurAirportsBatch(tx, 'aeropuertos', [
        identity.observacion as CatalogRecord,
      ]);
      return tx.orm.public.IdentidadAeropuerto.firstOrThrow(params);
    });
  }
}
