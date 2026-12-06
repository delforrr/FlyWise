import { Injectable, Optional } from '@nestjs/common';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import { periodosCerradosMapa } from '../dominio/periodos.js';
import { seriesTendencia } from './dominio/tendencia.js';
import type { ParRutaDto } from './dto/consulta-mapa.dto.js';
import { TendenciaRutaRepository } from './infraestructura/tendencia-ruta.repository.js';

/** Evolución mensual de la puntualidad de un par en la ventana de doce meses cerrados. */
@Injectable()
export class TendenciaRutaService {
  constructor(
    private readonly repository: TendenciaRutaRepository,
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  consultar(par: ParRutaDto) {
    const periodos = periodosCerradosMapa();
    const leer = async () => ({
      periodos: [...periodos].sort(),
      series: seriesTendencia(
        periodos,
        await this.repository.meses(par, periodos),
      ),
    });
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['metricas'],
            recurso: 'metricas-tendencia',
            parametros: {
              origenId: par.origenId,
              destinoId: par.destinoId,
              ventana: periodos[0],
            },
            ttlSegundos: 120,
          },
          leer,
        )
      : leer();
  }
}
