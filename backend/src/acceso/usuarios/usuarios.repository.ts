import { Injectable } from '@nestjs/common';
import { bloquear } from '../../infraestructura/postgres/bloqueo-transaccional.js';
import type { Transaction } from '../../infraestructura/postgres/db.js';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import type { UserRole, Usuario } from './usuario.js';

/** Columnas de un usuario que se pueden exponer: nunca incluyen el hash de la contraseña. */
export type FilaUsuario = Pick<Usuario, 'id' | 'correo' | 'rol' | 'creadoEn'>;
export type CambiosUsuario = Partial<
  Pick<Usuario, 'correo' | 'hashContrasena' | 'rol'>
>;

/** Resultado de un cambio sobre un usuario; `ultimo-admin` indica que no se escribió nada. */
export type ResultadoCambio =
  | { resultado: 'ok'; usuario: FilaUsuario }
  | { resultado: 'inexistente' }
  | { resultado: 'ultimo-admin' };

/** Persistencia de las cuentas de usuario. */
@Injectable()
export class UsuariosRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get usuarios() {
    return this.prisma.models.Usuario.select('id', 'correo', 'rol', 'creadoEn');
  }

  async listar(): Promise<FilaUsuario[]> {
    return await this.usuarios.orderBy((user) => user.creadoEn.desc()).all();
  }

  buscarPorId(id: string): Promise<FilaUsuario | null> {
    return this.usuarios.first({ id });
  }

  buscarPorCorreo(correo: string): Promise<Usuario | null> {
    return this.prisma.models.Usuario.first({ correo });
  }

  crear(datos: {
    correo: string;
    hashContrasena: string;
    rol: UserRole;
  }): Promise<FilaUsuario> {
    return this.usuarios.create(datos);
  }

  /**
   * Abre la transacción: degradar al último ADMIN se comprueba y se rechaza
   * (`ultimo-admin`) antes de escribir, bajo el bloqueo `usuarios:admin`.
   */
  actualizar(id: string, cambios: CambiosUsuario): Promise<ResultadoCambio> {
    return this.prisma.db.transaction(async (tx) => {
      if (cambios.rol && cambios.rol !== 'ADMIN') {
        if (await this.esUltimoAdmin(tx, id, cambios.rol))
          return { resultado: 'ultimo-admin' };
      }
      const fila = await tx.orm.public.Usuario.select(
        'id',
        'correo',
        'rol',
        'creadoEn',
      )
        .where({ id })
        .update(cambios);
      return fila
        ? { resultado: 'ok', usuario: fila }
        : { resultado: 'inexistente' };
    });
  }

  /** Abre la transacción: no borra al último ADMIN (`ultimo-admin`). */
  eliminar(id: string): Promise<ResultadoCambio['resultado']> {
    return this.prisma.db.transaction(async (tx) => {
      if (await this.esUltimoAdmin(tx, id)) return 'ultimo-admin';
      const borrado = await tx.orm.public.Usuario.where({ id }).delete();
      return borrado ? 'ok' : 'inexistente';
    });
  }

  /** El bloqueo ordena los intentos simultáneos de degradar o borrar cuentas ADMIN. */
  private async esUltimoAdmin(
    tx: Transaction,
    id: string,
    rolNuevo?: UserRole,
  ): Promise<boolean> {
    await bloquear(tx, 'usuarios:admin');
    const objetivo = await tx.orm.public.Usuario.select('rol').first({ id });
    if (objetivo?.rol !== 'ADMIN' || rolNuevo === 'ADMIN') return false;
    const { total } = await tx.orm.public.Usuario.where({
      rol: 'ADMIN',
    }).aggregate((u) => ({ total: u.count() }));
    return Number(total) <= 1;
  }
}
