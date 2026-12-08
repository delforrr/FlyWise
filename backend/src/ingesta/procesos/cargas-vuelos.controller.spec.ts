import { CargasVuelosController } from './cargas-vuelos.controller.js';
import type { UsuarioDto } from '../../acceso/usuarios/dto/usuario.dto.js';

function crear(ultimoPublicado: string | null) {
  const mensual = jest.fn().mockResolvedValue({ ejecucionId: 'mes' });
  const tramo = jest.fn().mockResolvedValue({ ejecucionId: 'ruta' });
  const controller = new CargasVuelosController({
    coberturaMensual: 'Cobertura del proveedor',
    ultimoPeriodoMensual: () => Promise.resolve(ultimoPublicado),
    mensual,
    tramo,
  });
  return { controller, mensual, tramo };
}

const usuario = { id: 'solicitante' } as UsuarioDto;

it('envía el mes cerrado y el alcance al puerto de carga', async () => {
  const { controller, mensual, tramo } = crear(null);
  const { ultimoMesCerrado: periodo, ultimoMesMensual } =
    await controller.opciones();
  expect(ultimoMesMensual).toBeNull();
  await expect(
    controller.ejecutar({ alcance: 'mensual' }, usuario),
  ).resolves.toEqual({ ejecucionId: 'mes', periodo });
  await expect(
    controller.ejecutar(
      { alcance: 'tramo', periodo, origenId: 'o', destinoId: 'd' },
      usuario,
    ),
  ).resolves.toEqual({ ejecucionId: 'ruta', periodo });
  await expect(
    controller.ejecutar(
      { alcance: 'tramo', origenId: 'o', destinoId: 'o' },
      usuario,
    ),
  ).rejects.toThrow('Seleccioná dos aeropuertos distintos');
  expect(mensual).toHaveBeenCalledWith(
    { alcance: 'mensual', periodo },
    usuario.id,
  );
  expect(tramo).toHaveBeenCalledWith(
    { alcance: 'tramo', periodo, origenId: 'o', destinoId: 'd' },
    usuario.id,
  );
});

it('sin mes elegido, la carga mensual usa el último mes publicado por la fuente', async () => {
  const { controller, mensual } = crear('2026-09');
  await expect(controller.opciones()).resolves.toMatchObject({
    ultimoMesMensual: '2026-09',
  });
  await expect(
    controller.ejecutar({ alcance: 'mensual' }, usuario),
  ).resolves.toEqual({ ejecucionId: 'mes', periodo: '2026-09' });
  await controller.ejecutar(
    { alcance: 'mensual', periodo: '2026-07' },
    usuario,
  );
  expect(mensual).toHaveBeenLastCalledWith(
    { alcance: 'mensual', periodo: '2026-07' },
    usuario.id,
  );
});
