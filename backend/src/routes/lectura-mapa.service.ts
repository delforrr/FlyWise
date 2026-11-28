import { Injectable } from '@nestjs/common';
import { SIN_PUNTUALIDAD_AEROLINEA } from '../metrics/puntualidad-ruta.js';
import { MetricsService } from '../metrics/metrics.service.js';
import type { FiltroPuntualidadDto } from '../metrics/dto/consulta-mapa.dto.js';
import { RoutesService } from './routes.service.js';
import type { ExploreRoutesDto } from './dto/explore-routes.dto.js';
import type { GlobalRoutesDto } from './dto/global-routes.dto.js';
import {
  agruparOfertas,
  type AerolineaDeRuta,
  type LecturaMapa,
  type RutaAgrupada,
} from './rutas-mapa.js';

const porOtp = (a: AerolineaDeRuta, b: AerolineaDeRuta) =>
  (b.puntualidad.otp15 ?? -1) - (a.puntualidad.otp15 ?? -1) ||
  a.nombre.localeCompare(b.nombre);

const parDe = ({ origen, destino }: RutaAgrupada) => ({
  origenId: origen.id,
  destinoId: destino.id,
});

/** Compone las lecturas públicas del mapa: rutas del catálogo con su puntualidad publicada. */
@Injectable()
export class LecturaMapaService {
  constructor(
    private readonly routes: RoutesService,
    private readonly metrics: MetricsService,
  ) {}

  async explorar(dto: ExploreRoutesDto): Promise<LecturaMapa> {
    return this.conPuntualidad(
      dto,
      agruparOfertas(await this.routes.explore(dto)),
    );
  }

  /** Una ruta por conexión: la ida si existe y, si no, la vuelta. */
  async globales(dto: GlobalRoutesDto): Promise<LecturaMapa> {
    const conexiones = await this.routes.global(dto);
    return this.conPuntualidad(
      dto,
      conexiones.flatMap(({ ida, vuelta }) =>
        agruparOfertas(ida.length ? ida : vuelta).slice(0, 1),
      ),
    );
  }

  private async conPuntualidad(
    filtro: FiltroPuntualidadDto,
    rutas: RutaAgrupada[],
  ): Promise<LecturaMapa> {
    const directas = rutas.filter((ruta) => ruta.escalas === 0);
    const { periodo, aerolinea, de, deAerolineas } =
      await this.metrics.leerPuntualidad(filtro, directas.map(parDe));
    return {
      periodo,
      aerolinea,
      rutas: rutas.map((ruta) => {
        const otp = deAerolineas(ruta.escalas === 0 ? parDe(ruta) : undefined);
        return {
          ...ruta,
          // Las de mejor puntualidad primero; sin métrica quedan al final.
          aerolineas: ruta.aerolineas
            .map((a) => ({
              ...a,
              puntualidad:
                (a.iata && otp.get(a.iata)) || SIN_PUNTUALIDAD_AEROLINEA,
            }))
            .sort(porOtp),
          // La métrica mide vuelos sin escalas; una ruta con escalas no tiene muestra propia.
          puntualidad: de(ruta.escalas === 0 ? parDe(ruta) : undefined),
        };
      }),
    };
  }
}
