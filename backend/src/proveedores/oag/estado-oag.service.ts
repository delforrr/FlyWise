import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { OAG_CLAVE_ENTORNO } from './adaptador/flight-info.js';
import { esperaCuotaOag } from './cuota-oag.js';
import { SolicitudesOagRepository } from './infraestructura/solicitudes-oag.repository.js';

export interface EstadoOag {
  /** Hay una clave de suscripción en el entorno; sin ella no se puede ejecutar. */
  credencialConfigurada: boolean;
  /** El servicio OAG del sistema está pausado en Servicios. */
  pausado: boolean;
  /** Espera vigente de la cuota compartida (intervalo mínimo o `Retry-After` de OAG). */
  esperaCuotaMs: number;
}

/** Lo que impide o demora una carga OAG, para mostrarlo antes de pedirla. */
@Injectable()
export class EstadoOagService {
  constructor(
    private readonly solicitudes: SolicitudesOagRepository,
    private readonly entorno: ConfigService,
    private readonly redis: RedisService,
  ) {}

  async estado(): Promise<EstadoOag> {
    const clave = this.entorno.get<string>(OAG_CLAVE_ENTORNO)?.trim();
    const [sistema, esperaCuotaMs] = await Promise.all([
      this.solicitudes.servicioSistema(),
      clave
        ? esperaCuotaOag(this.redis.getClient(), clave).catch(() => 0)
        : Promise.resolve(0),
    ]);
    return {
      credencialConfigurada: !!clave,
      pausado: sistema.pausado,
      esperaCuotaMs,
    };
  }
}
