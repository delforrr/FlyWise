import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import {
  consultarContextoRuta,
  LecturaContextoRuta,
} from './aplicacion/contexto-ruta.js';
import { periodosCerradosMapa } from '../dominio/periodos.js';
import type { ContextoRutaDto } from './dto/contexto-ruta.dto.js';

const TTL_SEGUNDOS = 3600;

@Injectable()
export class ContextoRutaService {
  constructor(
    private readonly lectura: LecturaContextoRuta,
    @Optional() private readonly cache?: LecturasCacheService,
  ) {}

  consultar({ origenId, destinoId, periodo }: ContextoRutaDto) {
    if (periodo && !periodosCerradosMapa().includes(periodo)) {
      throw new BadRequestException(
        'El período debe estar entre los últimos doce meses cerrados',
      );
    }
    const consulta = { origenId, destinoId, periodo };
    const leer = () => consultarContextoRuta(this.lectura, consulta);
    return this.cache
      ? this.cache.leer(
          {
            dominios: ['indicadores', 'catalogo'],
            recurso: 'contexto-ruta',
            parametros: consulta,
            ttlSegundos: TTL_SEGUNDOS,
          },
          leer,
        )
      : leer();
  }
}
