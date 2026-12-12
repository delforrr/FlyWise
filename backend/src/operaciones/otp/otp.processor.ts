import { opcionesTrabajo } from '../../infraestructura/colas/opciones-trabajo.js';
import {
  COLA_OTP,
  PROGRAMADOR_RECALCULO,
  TRABAJO_OTP,
} from './otp.constants.js';
import { RETENCION_PERIODICA } from '../../infraestructura/redis/redis.config.js';
import { InjectQueue, Processor } from '@nestjs/bullmq';
import { ProcesadorRegistrado } from '../../infraestructura/colas/procesador-registrado.js';
import { Logger, type OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { OtpService } from './otp.service.js';

@Processor(COLA_OTP, { concurrency: 1 })
export class OtpProcessor extends ProcesadorRegistrado implements OnModuleInit {
  private readonly logger = new Logger(OtpProcessor.name);
  constructor(
    private readonly metrics: OtpService,
    @InjectQueue(COLA_OTP) private readonly queue: Queue,
  ) {
    super();
  }
  async onModuleInit() {
    // Barrido de métricas pendientes: hoy ningún flujo las marca (docs/decisiones/0004-publicacion-otp.md).
    await this.queue.upsertJobScheduler(
      PROGRAMADOR_RECALCULO,
      { every: 5000 },
      {
        name: TRABAJO_OTP.recalcular,
        opts: opcionesTrabajo({
          intentos: 3,
          retroceso: { type: 'exponential', delay: 1000 },
          retencion: RETENCION_PERIODICA,
        }),
      },
    );
  }
  async procesar() {
    try {
      const publicadas = await this.metrics.recalcularPendientes();
      if (publicadas) this.logger.log(`${publicadas} métricas recalculadas`);
      return publicadas;
    } catch (error) {
      this.logger.error('No se pudieron publicar las métricas', error);
      await this.metrics.registrarError(error);
      throw error;
    }
  }
}
