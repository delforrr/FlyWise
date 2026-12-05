import { ahoraUtc } from '../infrastructure/postgres/timestamp.js';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { escribirCatalogo } from '../catalogos/catalog-state.js';
import type { Database } from '../infrastructure/postgres/db.js';

export function cambiarRechazoIdentidadAeropuerto(
  db: Database,
  {
    fuente: proveedor,
    identificador,
  }: { fuente: 'OurAirports'; identificador: string },
  rechazado: boolean,
) {
  const params = { proveedor, identificador };
  return escribirCatalogo(db, async (tx) => {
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

export function rechazarTodasIdentidadesAeropuerto(db: Database) {
  return escribirCatalogo(db, async (tx) => {
    const pendientes = tx.orm.public.IdentidadAeropuerto.where({
      proveedor: 'OurAirports',
      aeropuertoId: null,
      rechazadoEn: null,
    });
    return await pendientes.updateAndCount({ rechazadoEn: ahoraUtc() });
  });
}
