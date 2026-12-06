import 'reflect-metadata';
import { IsString } from 'class-validator';
import { validarDto } from './validar-dto.js';

class Fixture {
  @IsString() nombre!: string;
}

describe('validarDto', () => {
  it('devuelve la instancia del DTO', async () => {
    await expect(validarDto(Fixture, { nombre: 'a' })).resolves.toBeInstanceOf(
      Fixture,
    );
  });
  it('informa los errores por campo, igual que el pipe global', async () => {
    await expect(validarDto(Fixture, { nombre: 1 })).rejects.toMatchObject({
      response: { errores: { nombre: ['Debe ser texto.'] } },
    });
  });
});
