import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IniciarSesionDto } from './iniciar-sesion.dto.js';
import { CrearUsuarioDto } from '../../usuarios/dto/crear-usuario.dto.js';
import { ActualizarUsuarioDto } from '../../usuarios/dto/actualizar-usuario.dto.js';

type Credenciales = new () => { correo?: string; password?: string };

describe.each<Credenciales>([
  IniciarSesionDto,
  CrearUsuarioDto,
  ActualizarUsuarioDto,
])('%s credentials', (Dto) => {
  it('normalizes correo while preserving the exact password, including symbols and spaces', () => {
    const dto = plainToInstance(Dto, {
      correo: ' USER@example.test ',
      password: ' strong password! ',
    });
    expect(validateSync(dto)).toEqual([]);
    expect(dto.correo).toBe('user@example.test');
    expect(dto.password).toBe(' strong password! ');
  });

  it.each(['é'.repeat(37), 'x'.repeat(73), 12345678])(
    'rejects passwords bcrypt cannot safely distinguish: %s',
    (password) => {
      const dto = plainToInstance(Dto, {
        correo: 'user@example.test',
        password,
      });
      expect(validateSync(dto)).not.toHaveLength(0);
    },
  );
});
