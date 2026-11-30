import { BadRequestException, Injectable } from '@nestjs/common';
import {
  consultarContextoRuta,
  LecturaContextoRuta,
} from './application/contexto-ruta.js';
import { periodosCerradosMapa } from './domain/periodos-mapa.js';
import type { ContextoRutaDto } from './dto/contexto-ruta.dto.js';

@Injectable()
export class ContextoRutaService {
  constructor(private readonly lectura: LecturaContextoRuta) {}

  consultar(consulta: ContextoRutaDto) {
    if (!periodosCerradosMapa().includes(consulta.periodo)) {
      throw new BadRequestException(
        'El período debe estar entre los últimos doce meses cerrados',
      );
    }
    return consultarContextoRuta(this.lectura, consulta);
  }
}
