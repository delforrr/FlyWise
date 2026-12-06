import { Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { desplazamiento } from '../../common/utilidades/paginacion.js';
import type { ConsultaCatalogoDto } from '../../common/dto/consulta-catalogo.dto.js';
import { escaparLike } from '../../infraestructura/postgres/escape-like.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { cantidadesRutas } from '../compartido/cantidades-rutas.js';

/** Consultas del catálogo de países. */
@Injectable()
export class PaisesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listar() {
    return await this.prisma.models.Pais.orderBy((pais) =>
      pais.nombre.asc(),
    ).all();
  }

  /** Página de países con sus aeropuertos y aerolíneas vigentes contados, y el total del filtro. */
  async listarConConteos({ busqueda, pagina, limite }: ConsultaCatalogoDto) {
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
        .offset(desplazamiento({ pagina, limite }))
        .limit(limite)
        .all(),
      query.aggregate((pais) => ({ total: pais.count() })),
    ]);
    return { datos, total: Number(resumen.total) };
  }

  buscarPorNombre(nombre: string) {
    return this.prisma.models.Pais.where((pais) =>
      pais.nombre.ilike(escaparLike(nombre)),
    ).first();
  }

  /** Aeropuertos vigentes del país con sus cantidades de rutas, sin ordenar ni recortar. */
  async aeropuertosVigentes(paisId: string) {
    return await this.prisma.models.Aeropuerto.where((airport) =>
      airport.paisId.eq(paisId),
    )
      .where({ archivadoEn: null })
      .with(cantidadesRutas(this.prisma.db))
      .all();
  }
}
