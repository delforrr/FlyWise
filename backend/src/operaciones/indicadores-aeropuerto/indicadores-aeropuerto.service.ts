import { Injectable, NotFoundException } from '@nestjs/common';
import { LecturasCacheService } from '../../infraestructura/cache/lecturas-cache.service.js';
import {
  consultarIndicadoresAeropuerto,
  LecturaIndicadoresAeropuerto,
} from './aplicacion/indicadores-aeropuerto.js';

const TTL_SEGUNDOS = 3600;

@Injectable()
export class IndicadoresAeropuertoService {
  constructor(
    private readonly lectura: LecturaIndicadoresAeropuerto,
    private readonly cache: LecturasCacheService,
  ) {}

  async consultar(id: string) {
    // Se comprueba antes de cachear: ids arbitrarios no deben crear claves.
    if (!(await this.lectura.existe(id)))
      throw new NotFoundException('Aeropuerto inexistente');
    return this.cache.leer(
      {
        dominios: ['indicadores', 'catalogo'],
        recurso: 'indicadores-aeropuerto',
        parametros: { id },
        ttlSegundos: TTL_SEGUNDOS,
      },
      () => consultarIndicadoresAeropuerto(this.lectura, id),
    );
  }
}
