import { ConfigService } from '@nestjs/config';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AutenticacionController } from './autenticacion.controller.js';
import { AutenticacionService } from './autenticacion.service.js';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto.js';

const user = {
  id: 'user-1',
  correo: 'admin@flywise.com',
  rol: 'ADMIN' as const,
};
const session = {
  refreshToken: 'refresh-token',
  remember: true,
  expiresAt: Date.now() + 7 * 86400000,
  response: { accessToken: 'jwt', user },
};

describe('AutenticacionController', () => {
  const service = {
    crearSesion: jest.fn(),
    refrescar: jest.fn(),
    sesion: jest.fn(),
    cerrarSesion: jest.fn(),
  };
  const res = {
    cookie: jest.fn<Response, [string, string, CookieOptions]>(),
    clearCookie: jest.fn(),
    setHeader: jest.fn(),
  };
  const response = res as unknown as Response;
  const controller = new AutenticacionController(
    service as unknown as AutenticacionService,
    new ConfigService({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://flywise.example',
    }),
  );
  const request = (headers = {}) =>
    ({
      headers: { 'x-flywise-session': '1', ...headers },
    }) as unknown as Request;

  beforeEach(() => {
    jest.resetAllMocks();
    service.crearSesion.mockResolvedValue(session);
    service.refrescar.mockResolvedValue(session);
  });

  it.each([false, true])(
    'envía cookie HttpOnly con persistencia solo cuando remember=%s',
    async (remember) => {
      service.crearSesion.mockResolvedValueOnce({ ...session, remember });
      const result = await controller.iniciarSesion(
        user,
        { correo: user.correo, password: 'password123', remember },
        request(),
        response,
      );
      expect(result).toEqual(session.response);
      expect(result).not.toHaveProperty('refreshToken');
      expect(service.crearSesion).toHaveBeenCalledWith(
        user,
        remember,
        undefined,
      );
      const options = res.cookie.mock.calls[0][2];
      expect(options).toMatchObject({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
      });
      if (remember) expect(options.maxAge).toBeGreaterThan(6 * 86400000);
      else expect(options).not.toHaveProperty('maxAge');
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    },
  );

  it('rota la cookie y limpia únicamente sesiones rechazadas, no errores transitorios', async () => {
    const req = request({ cookie: 'other=value; refresh_token=refresh-token' });
    expect(await controller.refrescar(req, response)).toEqual(session.response);
    expect(service.refrescar).toHaveBeenCalledWith('refresh-token');
    service.refrescar.mockRejectedValueOnce(new UnauthorizedException());
    await expect(controller.refrescar(req, response)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(res.clearCookie).toHaveBeenCalledWith(
      'refresh_token',
      expect.objectContaining({ path: '/' }),
    );
    res.clearCookie.mockClear();
    service.refrescar.mockRejectedValueOnce(new Error('Redis unavailable'));
    await expect(controller.refrescar(req, response)).rejects.toThrow(
      'Redis unavailable',
    );
    expect(res.clearCookie).not.toHaveBeenCalled();
  });

  it('valida SSR sin emitir JWT ni rotar la cookie', async () => {
    service.sesion.mockResolvedValueOnce(user);
    expect(
      await controller.sesion(
        request({ cookie: 'refresh_token=current' }),
        response,
      ),
    ).toEqual(user);
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('rechaza solicitudes de otro origen o sin la cabecera de sesión', async () => {
    await expect(
      controller.refrescar(
        request({ origin: 'https://attacker.example' }),
        response,
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      controller.refrescar(
        request({ 'x-flywise-session': undefined }),
        response,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(service.refrescar).not.toHaveBeenCalled();
  });

  it('cierra la sesión con JWT vencido o ausente y borra la cookie', async () => {
    await controller.cerrarSesion(
      'Bearer expired-jwt',
      request({ cookie: 'refresh_token=current' }),
      response,
    );
    expect(service.cerrarSesion).toHaveBeenCalledWith('expired-jwt', 'current');
    expect(res.clearCookie).toHaveBeenCalledWith(
      'refresh_token',
      expect.objectContaining({ httpOnly: true, path: '/' }),
    );
    await controller.cerrarSesion(
      undefined,
      request({ cookie: 'refresh_token=current' }),
      response,
    );
    expect(service.cerrarSesion).toHaveBeenLastCalledWith(undefined, 'current');
  });

  it('conserva el perfil y retira el registro público', () => {
    expect(controller.perfil(user)).toEqual(user);
    expect(controller).not.toHaveProperty('register');
  });

  it('valida remember como booleano y acepta contraseñas existentes con símbolos', () => {
    const body = { correo: user.correo, password: 'Password123!' };
    expect(
      validateSync(
        plainToInstance(IniciarSesionDto, { ...body, remember: true }),
      ),
    ).toEqual([]);
    expect(
      validateSync(
        plainToInstance(IniciarSesionDto, { ...body, remember: 'false' }),
      ),
    ).not.toEqual([]);
  });
});
