import { AdministracionRutasController } from './administracion-rutas.controller.js';
import { Module } from '@nestjs/common';
import { RoutesService } from './routes.service.js';
import { RoutesController } from './routes.controller.js';
import { LecturaMapaService } from './lectura-mapa.service.js';
import { MetricsModule } from '../metrics/metrics.module.js';

@Module({
  imports: [MetricsModule],
  controllers: [RoutesController, AdministracionRutasController],
  providers: [RoutesService, LecturaMapaService],
  exports: [RoutesService],
})
export class RoutesModule {}
