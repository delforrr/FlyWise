import { Module } from '@nestjs/common';
import { SesionesRefrescoService } from './sesiones-refresco.service.js';
import { AutenticacionService } from './autenticacion.service.js';
import { AutenticacionController } from './autenticacion.controller.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { PassportModule } from '@nestjs/passport';
import { LocalStrategy } from './estrategias/local.strategy.js';
import { JwtStrategy } from './estrategias/jwt.strategy.js';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    UsuariosModule,
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get('JWT_EXPIRES_IN') ?? '1h',
        },
      }),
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
