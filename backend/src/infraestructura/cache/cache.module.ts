import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { soloWorker } from '../../config/rol.js';
import {
  COLA_CALENTAMIENTO,
  RegistroCalentadores,
} from './calentamiento-cache.js';
import { CalentamientoProcessor } from './calentamiento.processor.js';
import { ColaCalentamiento } from './cola-calentamiento.js';
import { LecturasCacheService } from './lecturas-cache.service.js';
import { OrquestadorCalentamiento } from './orquestador-calentamiento.js';

@Global()
@Module({
  imports: [BullModule.registerQueue({ name: COLA_CALENTAMIENTO })],
  providers: [
    LecturasCacheService,
    RegistroCalentadores,
    OrquestadorCalentamiento,
    ColaCalentamiento,
    ...soloWorker(CalentamientoProcessor),
  ],
  exports: [LecturasCacheService, RegistroCalentadores],
})
export class CacheModule {}
