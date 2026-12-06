import { COLA_EUROCONTROL } from './eurocontrol.constants.js';
import { soloWorker } from '../../config/rol.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ColaEurocontrol } from './cola-eurocontrol.service.js';
import { EurocontrolService } from './eurocontrol.service.js';
import { EurocontrolProcessor } from './eurocontrol.processor.js';
import { IndicadoresRepository } from './infraestructura/indicadores.repository.js';
import { IndicadoresController } from './indicadores.controller.js';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';
@Module({
  imports: [
    EjecucionesModule,
    BullModule.registerQueue({ name: COLA_EUROCONTROL }),
  ],
  controllers: [IndicadoresController],
  providers: [
    EurocontrolService,
    ColaEurocontrol,
    ...soloWorker(EurocontrolProcessor),
    IndicadoresRepository,
  ],
})
export class EurocontrolModule {}
