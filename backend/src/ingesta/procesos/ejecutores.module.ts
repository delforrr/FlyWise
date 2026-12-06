import { Module } from '@nestjs/common';
import { RegistroEjecutores } from './registro-ejecutores.js';

/** Punto de encuentro entre ingesta y los proveedores que registran su ejecutor. */
@Module({ providers: [RegistroEjecutores], exports: [RegistroEjecutores] })
export class EjecutoresModule {}
