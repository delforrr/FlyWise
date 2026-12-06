import { BadRequestException, Injectable } from '@nestjs/common';
import {
  consultarContextoRuta,
  LecturaContextoRuta,
} from './aplicacion/contexto-ruta.js';
import { periodosCerradosMapa } from '../dominio/periodos.js';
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
