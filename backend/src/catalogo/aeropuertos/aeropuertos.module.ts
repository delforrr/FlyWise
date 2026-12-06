import { AeropuertosAdminController } from './aeropuertos-admin.controller.js';
import { Module } from '@nestjs/common';
import { AeropuertosEscrituraRepository } from './aeropuertos-escritura.repository.js';
import { AeropuertosRepository } from './aeropuertos.repository.js';
import { AeropuertosService } from './aeropuertos.service.js';
import { AeropuertosController } from './aeropuertos.controller.js';

@Module({
  controllers: [AeropuertosController, AeropuertosAdminController],
  providers: [
    AeropuertosService,
    AeropuertosRepository,
    AeropuertosEscrituraRepository,
  ],
})
export class AeropuertosModule {}
