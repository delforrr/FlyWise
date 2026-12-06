import { RutasAdminController } from './rutas-admin.controller.js';
import { Module } from '@nestjs/common';
import { proveedoresRutas } from './proveedores-rutas.js';
import { RutasService } from './rutas.service.js';
import { RutasController } from './rutas.controller.js';
import { LecturaMapaService } from '../../operaciones/otp/lectura-mapa.service.js';
import { OtpModule } from '../../operaciones/otp/otp.module.js';

@Module({
  imports: [OtpModule],
  controllers: [RutasController, RutasAdminController],
  providers: [...proveedoresRutas, LecturaMapaService],
  exports: [RutasService],
})
export class RutasModule {}
