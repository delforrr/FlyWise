import { Module } from '@nestjs/common';
import { LecturaIndicadoresAeropuerto } from './aplicacion/indicadores-aeropuerto.js';
import { IndicadoresAeropuertoController } from './indicadores-aeropuerto.controller.js';
import { IndicadoresAeropuertoService } from './indicadores-aeropuerto.service.js';
import { IndicadoresAeropuertoRepository } from './infraestructura/indicadores-aeropuerto.repository.js';

@Module({
  controllers: [IndicadoresAeropuertoController],
  providers: [
    IndicadoresAeropuertoService,
    {
      provide: LecturaIndicadoresAeropuerto,
      useClass: IndicadoresAeropuertoRepository,
    },
  ],
})
export class IndicadoresAeropuertoModule {}
