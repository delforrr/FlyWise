/**
 * Crea la primera cuenta ADMIN: no hay registro público y POST /usuarios exige un ADMIN.
 *
 *   npm run db:admin -- --correo admin@ejemplo.com
 *
 * La contraseña se toma de FLYWISE_ADMIN_CONTRASENA o se pide por consola: nunca como
 * argumento, para que no quede en el historial del shell ni en la lista de procesos.
 */
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { PrismaModule } from '../../infraestructura/postgres/prisma.module.js';
import { CrearUsuarioDto } from './dto/crear-usuario.dto.js';
import { UsuariosModule } from './usuarios.module.js';
import { UsuariosService } from './usuarios.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    UsuariosModule,
  ],
})
class CrearAdminModule {}

/** Valida correo y contraseña con las mismas reglas que POST /usuarios. */
export async function datosAdmin(
  correo: string | undefined,
  password: string,
): Promise<CrearUsuarioDto> {
  const dto = plainToInstance(CrearUsuarioDto, {
    correo,
    password,
    rol: 'ADMIN',
  });
  const errores = await validate(dto);
  if (errores.length) {
    const mensajes = errores.flatMap((e) => Object.values(e.constraints ?? {}));
    throw new Error(mensajes.join('; '));
  }
  return dto;
}

async function pedirContrasena(): Promise<string> {
  const desdeEntorno = process.env.FLYWISE_ADMIN_CONTRASENA;
  if (desdeEntorno) return desdeEntorno;
  // La salida de readline va a un sumidero para que la contraseña no se vea al tipearla.
  const silencio = new Writable({ write: (_trozo, _cod, listo) => listo() });
  const consola = createInterface({
    input: process.stdin,
    output: silencio,
    terminal: true,
  });
  process.stdout.write('Contraseña del administrador: ');
  try {
    return await consola.question('');
  } finally {
    consola.close();
    process.stdout.write('\n');
  }
}

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { correo: { type: 'string' } } });
  const dto = await datosAdmin(values.correo, await pedirContrasena());
  const app = await NestFactory.createApplicationContext(CrearAdminModule, {
    logger: ['error', 'warn'],
  });
  try {
    const admin = await app.get(UsuariosService).crear(dto);
    console.log(`Administrador creado: ${admin.correo} (${admin.id})`);
  } finally {
    await app.close();
  }
}

// Solo se ejecuta como script; importarlo (p. ej. desde las pruebas) no dispara la creación.
if (process.argv[1]?.endsWith('crear-admin.cli.js')) {
  principal().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
