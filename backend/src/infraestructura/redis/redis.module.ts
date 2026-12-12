import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { destinoRedis } from './redis.config.js';
import { RedisService } from './redis.service.js';
import { LatenciasRedis } from './latencias-redis.js';
import { REGISTRO_LATENCIAS } from '../../common/metricas/registro-latencias.js';
import { soloWorker } from '../../config/rol.js';
import { LimpiezaColasRetiradas } from '../colas/colas-retiradas.js';

@Global()
@Module({
  imports: [
    ConfigModule,
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        connection: destinoRedis(config),
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [
    RedisService,
    LatenciasRedis,
    { provide: REGISTRO_LATENCIAS, useExisting: LatenciasRedis },
    ...soloWorker(LimpiezaColasRetiradas),
  ],
  exports: [RedisService, LatenciasRedis, REGISTRO_LATENCIAS, BullModule],
})
export class RedisModule {}
