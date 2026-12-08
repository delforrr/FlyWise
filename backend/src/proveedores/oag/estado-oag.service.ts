import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { OAG_CLAVE_ENTORNO } from './adaptador/flight-info.js';
import type { EstadoFuenteDto } from '../comun/estado-fuente.dto.js';
import { esperaCuotaOag } from './cuota-oag.js';
import { ListadoOag } from './listado-oag.service.js';
import { SolicitudesOagRepository } from './infraestructura/solicitudes-oag.repository.js';

/** Lo que impide o demora una carga OAG, para mostrarlo antes de pedirla. */
@Injectable()
export class EstadoOagService {
  constructor(
    private readonly solicitudes: SolicitudesOagRepository,
    private readonly entorno: ConfigService,
    private readonly redis: RedisService,
    private readonly listado: ListadoOag,
  ) {}

  async estado(): Promise<EstadoFuenteDto> {
    const clave = this.entorno.get<string>(OAG_CLAVE_ENTORNO)?.trim();
    const [sistema, esperaCuotaMs, cargas] = await Promise.all([
      this.solicitudes.servicioSistema(),
      clave
        ? esperaCuotaOag(this.redis.getClient(), clave).catch(() => 0)
        : Promise.resolve(0),
      this.listado.listar(),
    ]);
    return {
      credencial: !!clave,
      pausado: sistema.pausado,
      parcial: false,
      esperaCuotaMs,
      ultimaCarga: cargas[0] ?? null,
      ultimoPeriodo:
        cargas
          .filter((carga) => carga.estado === 'completed')
          .flatMap((carga) => carga.periodo ?? [])
          .sort()
          .at(-1) ?? null,
    };
  }
}
