import { AerolineasAdminController } from './aerolineas-admin.controller.js';
import { Module } from '@nestjs/common';
import { AerolineasRepository } from './aerolineas.repository.js';
import { AerolineasService } from './aerolineas.service.js';
import { AerolineasController } from './aerolineas.controller.js';

@Module({
  controllers: [AerolineasController, AerolineasAdminController],
  providers: [AerolineasService, AerolineasRepository],
})
export class AerolineasModule {}
