import { Module } from '@nestjs/common';
import { SesionesRefrescoService } from './sesiones-refresco.service.js';
import { AutenticacionService } from './autenticacion.service.js';
import { AutenticacionController } from './autenticacion.controller.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { PassportModule } from '@nestjs/passport';
import { LocalStrategy } from './estrategias/local.strategy.js';
import { JwtStrategy } from './estrategias/jwt.strategy.js';
import { JwtModule } from '@nestjs/jwt';
import { limiteAutenticacion } from './limite-autenticacion.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { opcionesJwt } from './opciones-jwt.js';

@Module({
  imports: [
    UsuariosModule,
    PassportModule,
    limiteAutenticacion(),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => opcionesJwt(configService),
      inject: [ConfigService],
    }),
  ],
  providers: [
    SesionesRefrescoService,
    AutenticacionService,
    LocalStrategy,
    JwtStrategy,
  ],
  controllers: [AutenticacionController],
})
export class AutenticacionModule {}
