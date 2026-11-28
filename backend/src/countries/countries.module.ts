import { Module } from '@nestjs/common';
import { CountriesService } from './countries.service.js';
import { CountriesController } from './countries.controller.js';
import { AdministracionPaisesController } from './administracion-paises.controller.js';

@Module({
  controllers: [CountriesController, AdministracionPaisesController],
  providers: [CountriesService],
  exports: [CountriesService],
})
export class CountriesModule {}
