import { COLA_OTP } from './otp.constants.js';
import { Module, type Provider } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { LecturaContextoRuta } from './aplicacion/contexto-ruta.js';
import { LecturaContextoRutaPostgres } from './infraestructura/lectura-contexto-ruta.js';
import { ContextoRutaService } from './contexto-ruta.service.js';
import { OtpRepository } from './infraestructura/otp.repository.js';
import { CambiosMetricasRepository } from './infraestructura/cambios-metricas.repository.js';
import { OtpService } from './otp.service.js';
import { OtpController } from './otp.controller.js';
import { OtpProcessor } from './otp.processor.js';

export const proveedoresContextoRuta: Provider[] = [
  ContextoRutaService,
  { provide: LecturaContextoRuta, useClass: LecturaContextoRutaPostgres },
];

@Module({
  imports: [BullModule.registerQueue({ name: COLA_OTP })],
  providers: [
    OtpService,
    OtpRepository,
    CambiosMetricasRepository,
    OtpProcessor,
    ...proveedoresContextoRuta,
  ],
  controllers: [OtpController],
  exports: [OtpService, CambiosMetricasRepository],
})
export class OtpModule {}
