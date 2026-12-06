import { datosAdmin } from './crear-admin.cli.js';

describe('datosAdmin', () => {
  it('normaliza el correo y fija el rol ADMIN', async () => {
    const dto = await datosAdmin(' Admin@FlyWise.com ', 'contrasena-segura');
    expect(dto).toMatchObject({ correo: 'admin@flywise.com', rol: 'ADMIN' });
  });

  it('rechaza un correo ausente o inválido', async () => {
    await expect(datosAdmin(undefined, 'contrasena-segura')).rejects.toThrow(
      'correo',
    );
    await expect(
      datosAdmin('no-es-correo', 'contrasena-segura'),
    ).rejects.toThrow('correo');
  });

  it('rechaza una contraseña de menos de 8 caracteres', async () => {
    await expect(datosAdmin('admin@flywise.com', 'corta')).rejects.toThrow(
      '8 caracteres',
    );
  });
});
