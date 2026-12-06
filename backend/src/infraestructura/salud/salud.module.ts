import { Module } from '@nestjs/common';
import { SaludController } from './salud.controller.js';
import { SaludRepository } from './salud.repository.js';

@Module({
  controllers: [SaludController],
  providers: [SaludRepository],
})
export class SaludModule {}
