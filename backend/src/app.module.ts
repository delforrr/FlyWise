import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { crearValidationPipe } from './common/validacion/validation-pipe.js';
import { FiltroExcepcionesHttp } from './common/filtros/http-exception.filter.js';
import { InterceptorTiempoRespuesta } from './common/interceptores/performance.interceptor.js';
import { OtpModule } from './operaciones/otp/otp.module.js';
import { IndicadoresAeropuertoModule } from './operaciones/indicadores-aeropuerto/indicadores-aeropuerto.module.js';
import {
  Module,
  type MiddlewareConsumer,
  type NestModule,
} from '@nestjs/common';
import { registrarHttp } from './common/logging/registrar-http.js';
import { ConfigModule } from '@nestjs/config';
import { validate } from './config/env.validation.js';
import { PrismaModule } from './infraestructura/postgres/prisma.module.js';
import { RedisModule } from './infraestructura/redis/redis.module.js';
import { CacheModule } from './infraestructura/cache/cache.module.js';
import { SaludModule } from './infraestructura/salud/salud.module.js';
import { AutenticacionModule } from './acceso/autenticacion/autenticacion.module.js';
import { UsuariosModule } from './acceso/usuarios/usuarios.module.js';
import { AeropuertosModule } from './catalogo/aeropuertos/aeropuertos.module.js';
import { PaisesModule } from './catalogo/paises/paises.module.js';
import { AerolineasModule } from './catalogo/aerolineas/aerolineas.module.js';
import { RutasModule } from './catalogo/rutas/rutas.module.js';
import { CatalogosModule } from './proveedores/catalogos/catalogos.module.js';
import { OagModule } from './proveedores/oag/oag.module.js';
import { BtsModule } from './proveedores/bts/bts.module.js';
import { AnacBrasilModule } from './proveedores/anac-brasil/anac-brasil.module.js';
import { MonitoreoModule } from './ingesta/monitoreo/monitoreo.module.js';
import { ProcesosModule } from './ingesta/procesos/procesos.module.js';
import { VuelosModule } from './operaciones/vuelos/vuelos.module.js';
import { AnacModule } from './proveedores/anac/anac.module.js';
import { EurocontrolModule } from './proveedores/eurocontrol/eurocontrol.module.js';
import { TurismoModule } from './turismo/turismo.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
    }),
    PrismaModule,
    RedisModule,
    CacheModule,
    SaludModule,
    AutenticacionModule,
    UsuariosModule,
    AeropuertosModule,
    PaisesModule,
    AerolineasModule,
    RutasModule,
    ProcesosModule,
    MonitoreoModule,
    OagModule,
    CatalogosModule,
    BtsModule,
    AnacBrasilModule,
    VuelosModule,
    OtpModule,
    IndicadoresAeropuertoModule,
    AnacModule,
    EurocontrolModule,
    TurismoModule,
  ],
  // Se registran aquí y no en main.ts para que también rijan en las e2e que levantan AppModule.
  providers: [
    { provide: APP_PIPE, useFactory: crearValidationPipe },
    { provide: APP_FILTER, useClass: FiltroExcepcionesHttp },
    { provide: APP_INTERCEPTOR, useClass: InterceptorTiempoRespuesta },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(registrarHttp).forRoutes('{*ruta}');
  }
}
