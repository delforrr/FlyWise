import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EurocontrolService } from './eurocontrol.service.js';
import { EurocontrolProcessor } from './eurocontrol.processor.js';
import { IndicadoresStore } from './infrastructure/indicadores.store.js';
import { IndicadoresController } from './indicadores.controller.js';
@Module({
  imports: [BullModule.registerQueue({ name: 'eurocontrol-queue' })],
  controllers: [IndicadoresController],
  providers: [EurocontrolService, EurocontrolProcessor, IndicadoresStore],
})
export class IndicadoresModule {}
