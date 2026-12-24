import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { OAG_CLAVE_ENTORNO } from './adaptador/flight-info.js';
import {
  consumoOag,
  periodoFacturacionOag,
  type ConsumoOag,
  type PlanOag,
} from './aplicacion/presupuesto-oag.js';
import { fijarConsumoOag, leerConsumoOag } from './presupuesto-oag.js';
import { esPausaPorCuota, esperaCuotaOag } from './cuota-oag.js';

/** Plan gratuito de OAG: 1.000 llamadas por mes. */
export const LIMITE_MENSUAL_OAG_POR_DEFECTO = 1000;

export function limiteMensualOag(config: ConfigService) {
  return Number(
    config.get('OAG_MONTHLY_CALL_LIMIT', LIMITE_MENSUAL_OAG_POR_DEFECTO),
  );
}

/** Límite mensual y día de renovación del plan contratado. */
export function planOag(config: ConfigService): Required<PlanOag> {
  const dia = Number(config.get('OAG_QUOTA_RENEWAL_DAY', 1));
  return {
    limite: limiteMensualOag(config),
    // Hasta el 28 existe en todos los meses.
    diaRenovacion: Number.isInteger(dia) && dia >= 1 && dia <= 28 ? dia : 1,
  };
}

/** Plan gratuito: 10 peticiones por minuto, con margen. */
export const INTERVALO_MINIMO_OAG_POR_DEFECTO = 6100;

export function intervaloMinimoOag(config: ConfigService) {
  return Number(
    config.get('OAG_MIN_REQUEST_INTERVAL_MS', INTERVALO_MINIMO_OAG_POR_DEFECTO),
  );
}

/** Consumo mensual de la suscripción OAG: lectura para la administración y corrección manual. */
@Injectable()
export class ConsumoOagService {
  constructor(
    private readonly entorno: ConfigService,
    private readonly redis: RedisService,
  ) {}

  get plan() {
    return planOag(this.entorno);
  }

  get limite() {
    return this.plan.limite;
  }

  /** Separación entre llamadas que impone el plan. */
  get intervaloMs() {
    return intervaloMinimoOag(this.entorno);
  }

  /**
   * Milisegundos de la pausa por cuota que pidió OAG. Es 0 si solo falta la separación entre
   * llamadas, sin credencial o si Redis no responde.
   */
  async esperaMs(): Promise<number> {
    const clave = this.clave();
    if (!clave) return 0;
    const espera = await esperaCuotaOag(this.redis.getClient(), clave).catch(
      () => 0,
    );
    return esPausaPorCuota(espera, this.intervaloMs) ? espera : 0;
  }

  /** Sin credencial no hay suscripción que consuma: el mes figura sin uso. */
  async leer(ahora = new Date()): Promise<ConsumoOag> {
    const clave = this.clave();
    if (!clave) return consumoOag(this.periodo(ahora), 0, this.plan);
    return leerConsumoOag(this.redis.getClient(), clave, this.plan, ahora);
  }

  async fijar(usadas: number, ahora = new Date()) {
    const clave = this.clave();
    if (!clave)
      throw new ConflictException(
        'OAG no cuenta con una credencial configurada',
      );
    if (this.limite > 0 && usadas > this.limite)
      throw new BadRequestException(
        `El consumo no puede superar el límite mensual (${this.limite})`,
      );
    await fijarConsumoOag(
      this.redis.getClient(),
      clave,
      usadas,
      this.periodo(ahora),
    );
    return this.leer(ahora);
  }

  private periodo(ahora: Date) {
    return periodoFacturacionOag(ahora, this.plan.diaRenovacion);
  }

  private clave() {
    return this.entorno.get<string>(OAG_CLAVE_ENTORNO)?.trim();
  }
}
