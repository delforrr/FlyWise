import { or } from '@prisma/orm-postgres/orm-client';
import {
  cantidadesRutas,
  sumarCantidadesRutas,
} from '../catalogos/cantidades-rutas.js';
import { escaparLike } from '../infrastructure/postgres/escape-like.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import { countryContinent } from './continents.js';
import type { ConsultaCatalogoDto } from '../common/dto/consulta-catalogo.dto.js';

@Injectable()
export class CountriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const paises = await this.prisma.models.Pais.orderBy((pais) =>
      pais.nombre.asc(),
    ).all();
    return paises.map((pais) => ({
      ...pais,
      continent: countryContinent(pais.codigoIso),
    }));
  }

  /** Lectura administrativa paginada; cuenta aeropuertos y aerolíneas vigentes de cada país. */
  async listarAdmin({ busqueda, pagina, limite }: ConsultaCatalogoDto) {
    const query = busqueda
      ? this.prisma.models.Pais.where((pais) =>
          or(
            pais.nombre.ilike(`%${escaparLike(busqueda)}%`),
            pais.codigoIso.ilike(`%${escaparLike(busqueda)}%`),
          ),
        )
      : this.prisma.models.Pais;
    const [datos, resumen] = await Promise.all([
      query
        .include('aeropuertos', (a) => a.where({ archivadoEn: null }).count())
        .include('aerolineas', (a) => a.where({ archivadoEn: null }).count())
        .orderBy([(pais) => pais.nombre.asc(), (pais) => pais.id.asc()])
        .offset((pagina - 1) * limite)
        .limit(limite)
        .all(),
      query.aggregate((pais) => ({ total: pais.count() })),
    ]);
    return {
      datos: datos.map(({ aeropuertos, aerolineas, ...pais }) => ({
        ...pais,
        cantidadAeropuertos: aeropuertos,
        cantidadAerolineas: aerolineas,
      })),
      total: Number(resumen.total),
      pagina,
      limite,
    };
  }

  async findByName(nombre: string) {
    const pais = await this.prisma.models.Pais.where((pais) =>
      pais.nombre.ilike(escaparLike(nombre)),
    ).first();
    if (!pais) throw new NotFoundException(`País "${nombre}" no encontrado`);
    // El conteo se calcula junto con el filtro y se ordena aquí: en SQL se recalcularía por fila.
    const aeropuertos = (
      await this.prisma.models.Aeropuerto.where((airport) =>
        airport.paisId.eq(pais.id),
      )
        .where({ archivadoEn: null })
        .with(cantidadesRutas(this.prisma.db))
        .all()
    )
      .map(sumarCantidadesRutas)
      .sort((a, b) => b.cantidadRutas - a.cantidadRutas)
      .slice(0, 50);
    return { ...pais, aeropuertos };
  }
}
