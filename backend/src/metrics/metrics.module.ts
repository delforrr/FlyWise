import { Module, type Provider } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { LecturaContextoRuta } from './application/contexto-ruta.js';
import { LecturaContextoRutaPostgres } from '../infrastructure/postgres/lectura-contexto-ruta.js';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { MetricsService } from './metrics.service.js';
import { MetricsController } from './metrics.controller.js';
import { MetricsProcessor } from './metrics.processor.js';

export const proveedoresContextoRuta: Provider[] = [
  ContextoRutaService,
  { provide: LecturaContextoRuta, useClass: LecturaContextoRutaPostgres },
];

@Module({
  imports: [BullModule.registerQueue({ name: 'metrics-queue' })],
  providers: [MetricsService, MetricsProcessor, ...proveedoresContextoRuta],
  controllers: [MetricsController],
  exports: [MetricsService],
})
export class MetricsModule {}
