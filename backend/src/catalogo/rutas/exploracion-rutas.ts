import {
  conexionesPorPopularidad,
  type ConexionElegible,
} from './seleccion-conexiones.js';
import { claveDirigida } from '../dominio/popularidad-rutas.js';
import { PopularidadRutasRepository } from './popularidad-rutas.repository.js';
import { RutasSinDatos } from './rutas-sin-datos.js';
import { Injectable, Optional } from '@nestjs/common';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { extremosDistintos } from '../dominio/ruta.js';
import type { ConsultaRutaDirectaDto } from './dto/consulta-ruta-directa.dto.js';
import type { ExplorarRutasDto } from './dto/explorar-rutas.dto.js';
import type { RutasGlobalesDto } from './dto/rutas-globales.dto.js';
import type { FiltroRiesgo } from './riesgo-rutas.repository.js';
import {
  ExploracionRutasRepository,
  type RouteWithRelations,
} from './exploracion-rutas.repository.js';

export interface GlobalConnection {
  id: string;
  origenId: string;
  destinoId: string;
  ida: DeckGlArcRoute[];
  vuelta: DeckGlArcRoute[];
}

interface ExtremoArco {
  id: string;
  icao: string | null;
  iata: string | null;
  nombre: string;
  ciudad: string | null;
  pais: string;
  codigoIsoPais: string | null;
  coordenadas: [number, number]; // [longitud, latitud] estándar Deck.gl
}

export interface DeckGlArcRoute {
  id: string;
  rutaId: string;
  origen: ExtremoArco;
  destino: ExtremoArco;
  aerolinea: {
    iata: string | null;
    nombre: string;
  };
  distanciaKm: number | null;
  distanciaNm: number | null;
  escalas: number;
}

const MENSAJE_EXTREMOS_IGUALES =
  'El origen y el destino deben ser aeropuertos distintos';
const KM_POR_MILLA_NAUTICA = 1.852;

const aDecimas = (valor: number) => Math.round(valor * 10) / 10;

/** Oferta con los extremos de su ruta ya resueltos; falla si la ruta dejó de existir. */
function conExtremos(ofertas: RouteWithRelations[]) {
  return ofertas.map((oferta) => {
    if (!oferta.ruta || !oferta.ruta.origen || !oferta.ruta.destino)
      throw new NotFoundException('La ruta ya no está disponible');
    return {
      ...oferta,
      origenId: oferta.ruta.origenId,
      destinoId: oferta.ruta.destinoId,
      origen: oferta.ruta.origen,
      destino: oferta.ruta.destino,
    };
  });
}

type OfertaConDistancia = ReturnType<typeof conExtremos>[number] & {
  distanciaKm: number;
};

type AeropuertoDeOferta = OfertaConDistancia['origen'];

function extremoArco(aeropuerto: AeropuertoDeOferta): ExtremoArco {
  return {
    id: aeropuerto.id,
    icao: aeropuerto.icao,
    iata: aeropuerto.iata,
    nombre: aeropuerto.nombre,
    ciudad: aeropuerto.ciudad,
    pais: aeropuerto.pais?.nombre ?? '',
    codigoIsoPais: aeropuerto.pais?.codigoIso ?? null,
    coordenadas: [aeropuerto.longitud, aeropuerto.latitud],
  };
}

function aArcoDeckGl(route: OfertaConDistancia): DeckGlArcRoute {
  const distanciaKm = route.distanciaKm;
  return {
    id: route.id,
    rutaId: route.rutaId,
    origen: extremoArco(route.origen),
    destino: extremoArco(route.destino),
    aerolinea: {
      iata: route.aerolinea?.iata ?? route.codigoAerolinea,
      nombre: route.aerolinea?.nombre ?? route.codigoAerolinea ?? 'Desconocida',
    },
    distanciaKm: aDecimas(distanciaKm),
    distanciaNm: aDecimas(distanciaKm / KM_POR_MILLA_NAUTICA),
    escalas: route.escalas,
  };
}

function exigirLugaresDistintos(dto: RutasGlobalesDto) {
  const mismoPais =
    dto.mode === 'paises' && dto.paisOrigenId === dto.paisDestinoId;
  const mismoContinente =
    dto.mode === 'continents' && dto.continenteOrigen === dto.continenteDestino;
  if (mismoPais || mismoContinente)
    throw new BadRequestException('Selecciona dos lugares diferentes');
}

function exigirParametrosCoherentes(dto: ExplorarRutasDto) {
  if (
    dto.origenId &&
    dto.origenId.toLowerCase() === dto.destinoId?.toLowerCase()
  )
    throw new BadRequestException(MENSAJE_EXTREMOS_IGUALES);
  if (dto.incluirRegreso && (!dto.origenId || !dto.destinoId))
    throw new BadRequestException('incluirRegreso requiere origen y destino');
}

function resumenDeAeropuerto(aeropuerto: AeropuertoDeOferta) {
  return {
    iata: aeropuerto.iata,
    nombre: aeropuerto.nombre,
    ciudad: aeropuerto.ciudad,
    pais: aeropuerto.pais?.nombre ?? null,
    codigoIsoPais: aeropuerto.pais?.codigoIso ?? null,
    coordenadas: [aeropuerto.longitud, aeropuerto.latitud],
  };
}

@Injectable()
export class ExploracionRutas {
  constructor(
    private readonly repository: ExploracionRutasRepository,
    private readonly popularidad: PopularidadRutasRepository,
    // Opcional como la caché: sin el módulo nadie declara rutas sin datos.
    @Optional() private readonly sinDatos?: RutasSinDatos,
  ) {}

  /** Distancia ortodrómica de cada oferta, calculada por PostGIS entre los aeropuertos de su ruta. */
  private async conDistancias(
    ofertas: RouteWithRelations[],
  ): Promise<OfertaConDistancia[]> {
    const rows = conExtremos(ofertas);
    if (!rows.length) return [];
    const byId = await this.repository.distanciasKm(rows.map(({ id }) => id));
    return rows.map((route) => {
      const distanciaKm = byId.get(route.id);
      if (distanciaKm === undefined)
        throw new NotFoundException('La ruta ya no está disponible');
      return { ...route, distanciaKm };
    });
  }

  async globales(
    dto: RutasGlobalesDto,
    riesgo?: FiltroRiesgo,
  ): Promise<GlobalConnection[]> {
    exigirLugaresDistintos(dto);
    const selected = await this.seleccionar(dto, riesgo);
    if (!selected.length) return [];
    const rows = await this.repository.ofertasConDetalle(
      selected.map(({ id }) => id),
    );
    const arcs = new Map(
      (await this.conDistancias(rows)).map((row) => [row.id, aArcoDeckGl(row)]),
    );
    const connections = new Map<string, GlobalConnection>();
    for (const row of selected) {
      const arc = arcs.get(row.id);
      if (!arc) continue;
      const id = `${row.origenId}/${row.destinoId}`;
      const conexion = connections.get(id) ?? {
        id,
        origenId: row.origenId,
        destinoId: row.destinoId,
        ida: [],
        vuelta: [],
      };
      connections.set(id, conexion);
      (arc.origen.id === row.origenId ? conexion.ida : conexion.vuelta).push(
        arc,
      );
    }
    return [...connections.values()];
  }

  /** Ofertas de las `limit` conexiones más populares que cumplen el filtro. */
  private async seleccionar(dto: RutasGlobalesDto, riesgo?: FiltroRiesgo) {
    const [pares, sinDatos] = await Promise.all([
      this.popularidad.leerPares(),
      this.sinDatos?.leer() ?? new Set<string>(),
    ]);
    const conexiones = conexionesPorPopularidad(pares, dto, sinDatos);
    const elegidas = (
      riesgo ? await this.dentroDeRiesgo(conexiones, riesgo) : conexiones
    ).slice(0, dto.limit);
    const ofertas = await this.repository.ofertasDeTramos(
      elegidas.flatMap(({ sentidos }) => sentidos),
    );
    const porTramo = new Map<string, string[]>();
    for (const { id, tramo } of ofertas)
      porTramo.set(tramo, [...(porTramo.get(tramo) ?? []), id]);
    return elegidas.flatMap(({ origenId, destinoId, sentidos }) =>
      sentidos
        .flatMap((sentido) => porTramo.get(claveDirigida(sentido)) ?? [])
        .map((id) => ({ id, origenId, destinoId })),
    );
  }

  /** Con filtro de riesgo solo quedan los sentidos con métrica dentro del máximo. */
  private async dentroDeRiesgo(
    conexiones: ConexionElegible[],
    riesgo: FiltroRiesgo,
  ) {
    const dentro = await this.repository.tramosDentroDeRiesgo(
      conexiones.flatMap(({ sentidos }) => sentidos),
      riesgo,
    );
    return conexiones.flatMap((conexion) => {
      const sentidos = conexion.sentidos.filter((t) =>
        dentro.has(claveDirigida(t)),
      );
      // El sentido que se muestra como origen → destino debe cumplir.
      return sentidos.length ? [{ ...conexion, sentidos }] : [];
    });
  }

  /**
   * Se ordena por la cantidad de rutas del aeropuerto de origen. Un ORDER BY con ese
   * conteo lo recalcula por fila (18 s con un hub), así que se leen las ofertas
   * candidatas con su origen, se cuentan los orígenes distintos una vez y solo
   * entonces se carga el detalle de las elegidas. Ver docs/redis-bullmq-baseline.md.
   */
  private async ofertasOrdenadas(
    candidatas: {
      id: string;
      ruta?: { origenId: string; destinoId: string } | null;
    }[],
    { incluirRegreso, limit = 100 }: ExplorarRutasDto,
  ) {
    const cantidades = await this.repository.cantidadesDeRutas([
      ...new Set(candidatas.map(({ ruta }) => ruta?.origenId ?? '')),
    ]);
    const ordenadas = candidatas
      .map(({ id, ruta }) => ({
        id,
        enlace: `${ruta?.origenId}/${ruta?.destinoId}`,
        cantidad: cantidades.get(ruta?.origenId ?? '') ?? 0,
      }))
      .sort((a, b) => b.cantidad - a.cantidad || (a.id < b.id ? -1 : 1));
    // El límite cuenta enlaces: cortar por oferta dejaba destinos fuera de un hub.
    const enlaces = new Set(ordenadas.map(({ enlace }) => enlace));
    const elegidos = new Set(
      [...enlaces].slice(0, incluirRegreso ? undefined : limit),
    );
    return ordenadas
      .filter(({ enlace }) => elegidos.has(enlace))
      .map(({ id }) => id);
  }

  async explorar(
    dto: ExplorarRutasDto,
    riesgo?: FiltroRiesgo,
  ): Promise<DeckGlArcRoute[]> {
    exigirParametrosCoherentes(dto);
    const rutas = await this.repository.rutasDelPar(dto);
    if (rutas?.length === 0) return [];
    const candidatas = await this.repository.candidatas(dto, rutas, riesgo);
    const ordenadas = await this.ofertasOrdenadas(candidatas, dto);
    if (!ordenadas.length) return [];
    const posicion = new Map(ordenadas.map((id, indice) => [id, indice]));
    const rows = (await this.repository.ofertasConDetalle(ordenadas)).sort(
      (a, b) => (posicion.get(a.id) ?? 0) - (posicion.get(b.id) ?? 0),
    );
    return (await this.conDistancias(rows)).map(aArcoDeckGl);
  }

  /** Id del único aeropuerto vigente con ese código IATA/ICAO. */
  private async aeropuertoPorCodigo(code: string) {
    const aeropuertos =
      await this.repository.aeropuertosVigentesPorCodigo(code);
    if (aeropuertos.length > 1)
      throw new ConflictException('Código de aeropuerto ambiguo');
    if (!aeropuertos.length)
      throw new NotFoundException(
        `Aeropuerto con código ${code} no encontrado`,
      );
    return aeropuertos[0].id;
  }

  async buscarDirecta(dto: ConsultaRutaDirectaDto) {
    const codigoOrigen = dto.origen.trim().toUpperCase();
    const codigoDestino = dto.destino.trim().toUpperCase();
    if (codigoOrigen === codigoDestino)
      throw new BadRequestException(MENSAJE_EXTREMOS_IGUALES);
    const origenId = await this.aeropuertoPorCodigo(codigoOrigen);
    const destinoId = await this.aeropuertoPorCodigo(codigoDestino);
    if (!extremosDistintos(origenId, destinoId))
      throw new BadRequestException(MENSAJE_EXTREMOS_IGUALES);

    const rows = await this.repository.ofertasDirectas(origenId, destinoId);
    const rutas = await this.conDistancias(rows);
    if (!rutas.length)
      throw new NotFoundException(
        `No se encontraron vuelos directos entre ${codigoOrigen} y ${codigoDestino}`,
      );

    const first = rutas[0];
    const distanciaKm = first.distanciaKm;
    return {
      origen: resumenDeAeropuerto(first.origen),
      destino: resumenDeAeropuerto(first.destino),
      distanciaKm: aDecimas(distanciaKm),
      distanciaNm: aDecimas(distanciaKm / KM_POR_MILLA_NAUTICA),
      cantidadOperadores: rutas.length,
      operadores: rutas.map((r) => ({
        nombreAerolinea:
          r.aerolinea?.nombre ?? r.codigoAerolinea ?? 'Desconocida',
        iataAerolinea: r.aerolinea?.iata ?? r.codigoAerolinea,
        escalas: r.escalas,
      })),
    };
  }
}
