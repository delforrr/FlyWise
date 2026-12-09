import { COLA_ANAC } from './anac.constants.js';
import { soloWorker } from '../../config/rol.js';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AnacController } from './anac.controller.js';
import { AnacService } from './anac.service.js';
import { ActividadRepository } from './infraestructura/actividad.repository.js';
import { RechazosAnacRepository } from './infraestructura/correspondencias.repository.js';
import { AnacProcessor } from './anac.processor.js';
import { EjecucionesModule } from '../../ingesta/ejecuciones/ejecuciones.module.js';

@Module({
  imports: [EjecucionesModule, BullModule.registerQueue({ name: COLA_ANAC })],
  controllers: [AnacController],
  providers: [
    AnacService,
    ActividadRepository,
    RechazosAnacRepository,
    ...soloWorker(AnacProcessor),
  ],
})
export class AnacModule {}
