import { Module } from '@nestjs/common';
import { UsuariosRepository } from './usuarios.repository.js';
import { UsuariosService } from './usuarios.service.js';
import { UsuariosController } from './usuarios.controller.js';

@Module({
  providers: [UsuariosService, UsuariosRepository],
  controllers: [UsuariosController],
  exports: [UsuariosService],
})
export class UsuariosModule {}
