import { Injectable, Logger } from '@nestjs/common';
import type { RegistroLatencias } from '../../common/metricas/registro-latencias.js';
import { RedisService } from './redis.service.js';

/** Muestras que se conservan por ruta: un buffer circular, no un historial. */
export const MUESTRAS_POR_RUTA = 500;
/** Una ruta que deja de usarse desaparece sola de Redis (noeviction no admite crecer sin tope). */
const VIGENCIA_SEGUNDOS = 7 * 24 * 3600;
const INDICE = 'flywise:latencias:rutas';
const claveDe = (ruta: string) => `flywise:latencias:${ruta}`;

/**
 * Latencias por ruta en Redis, compartidas por todos los procesos de la API:
 * LPUSH + LTRIM mantiene las últimas `MUESTRAS_POR_RUTA` muestras de cada una.
 */
@Injectable()
export class LatenciasRedis implements RegistroLatencias {
  private readonly logger = new Logger(LatenciasRedis.name);

  constructor(private readonly redis: RedisService) {}

  registrar(clave: string, milisegundos: number) {
    const key = claveDe(clave);
    this.redis
      .getClient()
      .multi()
      .lpush(key, String(milisegundos))
      .ltrim(key, 0, MUESTRAS_POR_RUTA - 1)
      .expire(key, VIGENCIA_SEGUNDOS)
      .sadd(INDICE, clave)
      .expire(INDICE, VIGENCIA_SEGUNDOS)
      .exec()
      .catch((error: unknown) => {
        this.logger.debug(
          `No se registró la latencia de ${clave}: ${String(error)}`,
        );
      });
  }

  /** Muestras en milisegundos por clave de ruta; las más recientes primero. */
  async leerMuestras(): Promise<Record<string, number[]>> {
    const client = this.redis.getClient();
    const rutas = await client.smembers(INDICE);
    const listas = await Promise.all(
      rutas.map((ruta) => client.lrange(claveDe(ruta), 0, -1)),
    );
    return Object.fromEntries(
      rutas.map((ruta, i) => [ruta, listas[i].map(Number)]),
    );
  }
}
