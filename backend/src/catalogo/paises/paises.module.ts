import { Module } from '@nestjs/common';
import { PaisesRepository } from './paises.repository.js';
import { PaisesService } from './paises.service.js';
import { PaisesController } from './paises.controller.js';
import { PaisesAdminController } from './paises-admin.controller.js';

@Module({
  controllers: [PaisesController, PaisesAdminController],
  providers: [PaisesService, PaisesRepository],
})
export class PaisesModule {}
