import { Module } from '@nestjs/common';
import { DestinosController } from './destinos.controller.js';
import { DestinosRepository } from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';

@Module({
  controllers: [DestinosController],
  providers: [DestinosService, DestinosRepository],
})
export class TurismoModule {}
