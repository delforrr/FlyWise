import { MetricsModule } from './metrics/metrics.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validate } from './config/env.validation.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaModule } from './infrastructure/postgres/prisma.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { CacheModule } from './infrastructure/cache/cache.module.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { AirportsModule } from './airports/airports.module.js';
import { CountriesModule } from './countries/countries.module.js';
import { AirlinesModule } from './airlines/airlines.module.js';
import { RoutesModule } from './routes/routes.module.js';
import { EtlModule } from './etl/etl.module.js';
import { VuelosModule } from './vuelos/vuelos.module.js';
import { ActividadModule } from './actividad/actividad.module.js';
import { IndicadoresModule } from './indicadores/indicadores.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate,
    }),
    PrismaModule,
    RedisModule,
    CacheModule,
    HealthModule,
    AuthModule,
    UsersModule,
    AirportsModule,
    CountriesModule,
    AirlinesModule,
    RoutesModule,
    EtlModule,
    VuelosModule,
    MetricsModule,
    ActividadModule,
    IndicadoresModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
