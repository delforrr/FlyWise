import { Module } from '@nestjs/common';
import { OtpModule } from '../otp/otp.module.js';
import { VuelosRepository } from './infraestructura/vuelos.repository.js';
import { VuelosService } from './vuelos.service.js';
import { ConsultaOperacionesService } from './consulta-operaciones.service.js';
import { VuelosController } from './vuelos.controller.js';
@Module({
  imports: [OtpModule],
  providers: [VuelosService, ConsultaOperacionesService, VuelosRepository],
  controllers: [VuelosController],
  exports: [VuelosService],
})
export class VuelosModule {}
