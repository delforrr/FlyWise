import { Injectable } from '@nestjs/common';
import { and } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import type {
  AeropuertoPopular,
  ParPopular,
} from '../dominio/popularidad-rutas.js';

/** Aerolíneas de una ruta dirigida visible con vuelos directos. */
interface RutaOperada {
  origenId: string;
  destinoId: string;
  aerolineas: number;
}

/** Pares de aeropuertos con lo necesario para ordenarlos por popularidad. */
@Injectable()
export class PopularidadRutasRepository {
  constructor(private readonly prisma: PrismaService) {}

  async leerPares(): Promise<ParPopular[]> {
    const rutas = await this.rutasOperadas();
    const aeropuertos = await this.aeropuertos(rutas);
    const pares = new Map<string, ParPopular>();
    for (const { origenId, destinoId, aerolineas } of rutas) {
      const origen = aeropuertos.get(origenId);
      const destino = aeropuertos.get(destinoId);
      if (!origen || !destino || origenId === destinoId) continue;
      const esIda =
        origen.codigo.localeCompare(destino.codigo) < 0 ||
        (origen.codigo === destino.codigo && origenId < destinoId);
      const [a, b] = esIda ? [origen, destino] : [destino, origen];
      const clave = `${a.id}/${b.id}`;
      const par = pares.get(clave) ?? {
        a,
        b,
        aerolineas: 0,
        ida: false,
        vuelta: false,
      };
      par[esIda ? 'ida' : 'vuelta'] = true;
      par.aerolineas = Math.max(par.aerolineas, aerolineas);
      pares.set(clave, par);
    }
    return [...pares.values()];
  }

  private async rutasOperadas() {
    const { db } = this.prisma;
    const { rutas, ofertas_ruta, aerolineas } = db.sql.public;
    const filas = await db.query(
      rutas
        .as('ruta')
        .innerJoin(ofertas_ruta.as('oferta'), (f, sql) =>
          sql.eq(f.oferta.ruta_id, f.ruta.id),
        )
        .outerLeftJoin(aerolineas.as('operadora'), (f, sql) =>
          sql.eq(f.operadora.id, f.oferta.aerolinea_id),
        )
        .select((f) => ({
          origenId: f.ruta.origen_id,
          destinoId: f.ruta.destino_id,
          compartido: f.oferta.codigo_compartido,
        }))
        .select('ofertas', (_f, sql) => sql.count())
        .where((f, sql) =>
          sql.and(
            sql.eq(f.ruta.archivado_en, null),
            sql.eq(f.oferta.archivado_en, null),
            sql.eq(f.oferta.escalas, 0),
            sql.or(
              sql.eq(f.oferta.aerolinea_id, null),
              sql.eq(f.operadora.archivado_en, null),
            ),
          ),
        )
        .groupBy('origenId', 'destinoId', 'compartido')
        .build(),
    );
    const porRuta = new Map<string, RutaOperada>();
    for (const { origenId, destinoId, compartido, ofertas } of filas) {
      const clave = `${origenId}/${destinoId}`;
      const ruta = porRuta.get(clave) ?? {
        origenId,
        destinoId,
        aerolineas: 0,
      };
      if (!compartido) ruta.aerolineas += Number(ofertas);
      porRuta.set(clave, ruta);
    }
    return [...porRuta.values()];
  }

  /** Aeropuertos activos de las rutas, con cuántas tiene cada uno. */
  private async aeropuertos(rutas: RutaOperada[]) {
    const conexiones = new Map<string, number>();
    for (const { origenId, destinoId } of rutas)
      for (const id of [origenId, destinoId])
        conexiones.set(id, (conexiones.get(id) ?? 0) + 1);
    if (!conexiones.size) return new Map<string, AeropuertoPopular>();
    const filas = await this.prisma.models.Aeropuerto.where((a) =>
      and(a.id.in([...conexiones.keys()]), a.archivadoEn.isNull()),
    )
      .select('id', 'iata', 'icao', 'nombre', 'paisId')
      .include('pais', (pais) => pais.select('codigoIso'))
      .all();
    const compartidos = await this.iataCompartidos(
      filas.flatMap(({ iata }) => iata ?? []),
    );
    return new Map(
      filas.map(({ id, iata, icao, nombre, paisId, pais }) => [
        id,
        {
          id,
          codigo: iata ?? icao ?? nombre,
          iata: iata && !compartidos.has(iata) ? iata : null,
          paisId,
          codigoIso: pais?.codigoIso ?? null,
          conexiones: conexiones.get(id)!,
        },
      ]),
    );
  }

  /** IATA de la lista que usa más de un aeropuerto activo. */
  private async iataCompartidos(codigos: string[]) {
    const usos = await this.prisma.models.Aeropuerto.where((a) =>
      and(a.iata.in(codigos), a.archivadoEn.isNull()),
    )
      .select('iata')
      .all();
    const vistos = new Set<string>();
    const compartidos = new Set<string>();
    for (const { iata } of usos)
      (vistos.has(iata!) ? compartidos : vistos).add(iata!);
    return compartidos;
  }
}
