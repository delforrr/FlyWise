import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { escribirCatalogo } from '../catalogos/catalog-state.js';
import type { Database } from '../infrastructure/postgres/db.js';

export function cambiarRechazoIdentidadAeropuerto(
  db: Database,
  params: { fuente: string; identificador: string },
  rechazado: boolean,
) {
  return escribirCatalogo(db, async (tx) => {
    const identidad =
      await tx.orm.public.IdentidadAeropuertoFuente.first(params);
    if (!identidad) throw new NotFoundException('Identidad no encontrada');
    if (identidad.aeropuertoId)
      throw new BadRequestException('La identidad ya está vinculada');
    if (Boolean(identidad.rechazadoEn) === rechazado) return identidad;
    return tx.orm.public.IdentidadAeropuertoFuente.where(params).update({
      rechazadoEn: rechazado ? ahoraUtc() : null,
    });
  });
}

export function rechazarTodasIdentidadesAeropuerto(db: Database) {
  return escribirCatalogo(db, async (tx) => {
    const pendientes = tx.orm.public.IdentidadAeropuertoFuente.where({
      aeropuertoId: null,
      rechazadoEn: null,
    }).where((i) => i.fuente.in(['OurAirports', 'OpenFlights']));
    return await pendientes.updateAndCount({ rechazadoEn: ahoraUtc() });
  });
}
