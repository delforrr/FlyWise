import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { ahoraUtc } from '../../infraestructura/postgres/timestamp.js';
import {
  escribirCatalogo,
  proteccionManual,
} from '../compartido/escritura-catalogo.js';
import { withCountryCode } from './aeropuerto-api.js';
import type {
  CrearAeropuertoDto,
  EditarAeropuertoDto,
} from './dto/administrar-aeropuerto.dto.js';
import { ubicacionAeropuerto } from './ubicacion.js';

/**
 * Escrituras administrativas del catálogo de aeropuertos. Sus validaciones (país, existencia,
 * archivado) corren dentro de la transacción bajo el bloqueo del catálogo: separarlas permitiría
 * carreras con el ETL. Por eso lanza las excepciones HTTP, igual que `escribirCatalogo`.
 */
@Injectable()
export class AeropuertosEscrituraRepository {
  constructor(private readonly prisma: PrismaService) {}

  crear(datos: CrearAeropuertoDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const pais = await tx.orm.public.Pais.first({ id: datos.paisId });
      if (!pais) throw new NotFoundException('El país no existe');
      const creado = await tx.orm.public.Aeropuerto.create({
        ...datos,
        ubicacion: ubicacionAeropuerto(datos.latitud, datos.longitud),
        protegidoManualmente: true,
      });
      return withCountryCode({ ...creado, pais });
    });
  }

  editar(id: string, datos: EditarAeropuertoDto) {
    return escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aeropuerto.first({ id });
      if (!actual) throw new NotFoundException('El aeropuerto no existe');
      if (actual.archivadoEn)
        throw new ConflictException('El aeropuerto está archivado');
      const { protegidoManualmente, ...cambios } = datos;
      const pais = datos.paisId
        ? await tx.orm.public.Pais.first({ id: datos.paisId })
        : undefined;
      if (datos.paisId && !pais)
        throw new NotFoundException('El país no existe');
      const editado = await tx.orm.public.Aeropuerto.where({ id }).update({
        ...cambios,
        ubicacion: ubicacionAeropuerto(
          datos.latitud ?? actual.latitud,
          datos.longitud ?? actual.longitud,
        ),
        protegidoManualmente: proteccionManual(
          cambios,
          protegidoManualmente,
          actual.protegidoManualmente,
        ),
      });
      return (
        editado &&
        withCountryCode({
          ...editado,
          pais: pais ?? (await tx.orm.public.Pais.first({ id: actual.paisId })),
        })
      );
    });
  }

  async archivar(id: string) {
    await escribirCatalogo(this.prisma.db, async (tx) => {
      const actual = await tx.orm.public.Aeropuerto.first({ id });
      if (!actual) throw new NotFoundException('El aeropuerto no existe');
      if (actual.archivadoEn) return;
      await tx.orm.public.Aeropuerto.where({ id }).update({
        archivadoEn: ahoraUtc(),
      });
    });
  }
}
