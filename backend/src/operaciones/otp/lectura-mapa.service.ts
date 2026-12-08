import { Injectable, Optional } from '@nestjs/common';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import { periodosCerradosMapa } from '../dominio/periodos.js';
import { SIN_PUNTUALIDAD_AEROLINEA } from './dominio/puntualidad-ruta.js';
import { OtpService } from './otp.service.js';
import type { FiltroPuntualidadDto } from './dto/consulta-mapa.dto.js';
import { RutasService } from '../../catalogo/rutas/rutas.service.js';
import type { FiltroRiesgo } from '../../catalogo/rutas/rutas.service.js';
import type { ExplorarRutasDto } from '../../catalogo/rutas/dto/explorar-rutas.dto.js';
import type { RutasGlobalesDto } from '../../catalogo/rutas/dto/rutas-globales.dto.js';
import {
  agruparOfertas,
  type AerolineaDeRuta,
  type LecturaMapa,
  type RutaAgrupada,
} from './rutas-mapa.js';

const porOtp = (a: AerolineaDeRuta, b: AerolineaDeRuta) =>
  (b.puntualidad.otp15 ?? -1) - (a.puntualidad.otp15 ?? -1) ||
  a.nombre.localeCompare(b.nombre);

/**
 * Solo la vista global sin filtros: ~52 variantes (límite × mes). El resto de los
 * modos y filtros, y la fecha de viaje (una clave por día), multiplicarían las
 * claves sobre un Redis compartido sin expulsión.
 */
function esCacheable(dto: RutasGlobalesDto) {
  return (
    dto.mode === 'global' &&
    !dto.fecha &&
    dto.riesgoMaximo === undefined &&
    !dto.aerolineaId &&
    !dto.paisOrigenId &&
    !dto.paisDestinoId &&
    !dto.continenteOrigen &&
    !dto.continenteDestino
  );
}

/** Modos en los que el usuario no elige el sentido: el arco puede representar cualquiera. */
const SENTIDO_LIBRE: RutasGlobalesDto['mode'][] = ['global', 'domestic'];

const conDatos = (ruta: LecturaMapa['rutas'][number]) =>
  ruta.puntualidad.resultado.nivel !== 'SIN_DATOS';

const parDe = ({ origen, destino }: RutaAgrupada) => ({
  origenId: origen.id,
  destinoId: destino.id,
});

/** Compone las lecturas públicas del mapa: rutas del catálogo con su puntualidad publicada. */
@Injectable()
export class LecturaMapaService {
  constructor(
    private readonly routes: RutasService,
    private readonly metrics: OtpService,
    // Opcional: sin caché (pruebas, otros procesos) la lectura va directa a la base.
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  async explorar(dto: ExplorarRutasDto): Promise<LecturaMapa> {
    const riesgo = await this.filtroRiesgo(dto);
    if (riesgo === null) return this.conPuntualidad(dto, []);
    return this.conPuntualidad(
      dto,
      agruparOfertas(await this.routes.explorar(dto, riesgo)),
    );
  }

  /**
   * Una ruta por conexión: la ida si existe y, si no, la vuelta. Con sentido libre,
   * la vuelta reemplaza a una ida sin datos cuando ella sí los tiene.
   */
  globales(dto: RutasGlobalesDto): Promise<LecturaMapa> {
    if (!this.cache || !esCacheable(dto)) return this.leerGlobales(dto);
    return this.cache.leer(
      {
        dominios: ['metricas', 'catalogo'],
        recurso: 'rutas-globales',
        // Sin período explícito se resuelve el último publicado de la ventana vigente.
        parametros: {
          limit: dto.limit,
          periodo: dto.periodo ?? null,
          ventana: periodosCerradosMapa()[0],
        },
        ttlSegundos: 120,
      },
      () => this.leerGlobales(dto),
    );
  }

  /**
   * Con riesgoMaximo, el filtro del catálogo sobre el período efectivo; sin él,
   * undefined. Si no hay período publicado no puede haber rutas con métrica: null.
   */
  private async filtroRiesgo(
    dto: FiltroPuntualidadDto,
  ): Promise<FiltroRiesgo | undefined | null> {
    if (dto.riesgoMaximo === undefined) return undefined;
    const periodo = await this.metrics.resolverPeriodo(dto);
    return periodo ? { periodo, riesgoMaximo: dto.riesgoMaximo } : null;
  }

  private async leerGlobales(dto: RutasGlobalesDto): Promise<LecturaMapa> {
    const riesgo = await this.filtroRiesgo(dto);
    if (riesgo === null) return this.conPuntualidad(dto, []);
    const conexiones = await this.routes.globales(dto, riesgo);
    const libre = SENTIDO_LIBRE.includes(dto.mode);
    const sentidos = conexiones.map(({ ida, vuelta }) =>
      [ida, vuelta]
        .flatMap((ofertas) => agruparOfertas(ofertas).slice(0, 1))
        .slice(0, libre ? 2 : 1),
    );
    const lectura = await this.conPuntualidad(dto, sentidos.flat());
    let siguiente = 0;
    return {
      ...lectura,
      rutas: sentidos.flatMap(({ length }) => {
        const candidatas = lectura.rutas.slice(
          siguiente,
          (siguiente += length),
        );
        const elegida = candidatas.find(conDatos) ?? candidatas[0];
        return elegida ? [elegida] : [];
      }),
    };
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
