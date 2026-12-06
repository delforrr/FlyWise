import { Test, TestingModule } from '@nestjs/testing';
import { JwtStrategy } from './jwt.strategy.js';
import { ConfigService } from '@nestjs/config';
import { AutenticacionService } from '../autenticacion.service.js';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let authService: jest.Mocked<AutenticacionService>;

  beforeEach(async () => {
    const mockConfigService = {
      getOrThrow: jest.fn().mockReturnValue('test-secret'),
    };

    const mockAuthService = {
      tokenRevocado: jest.fn().mockResolvedValue(false),
      sesionActiva: jest.fn().mockResolvedValue(true),
      perfil: jest.fn().mockResolvedValue({
        id: 'user-uuid',
        correo: 'admin@flywise.com',
        rol: 'ADMIN',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: AutenticacionService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    strategy = module.get<JwtStrategy>(JwtStrategy);
    authService = module.get(AutenticacionService);
  });

  it('should be defined', () => {
    expect(strategy).toBeDefined();
  });

  it('rejects an access token after its refresh session was revoked', async () => {
    authService.sesionActiva.mockResolvedValueOnce(false);
    await expect(
      strategy.validate(
        { headers: {} },
        {
          sub: 'user-uuid',
          correo: 'admin@flywise.com',
          sid: 'revoked-session',
        },
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(authService.perfil).not.toHaveBeenCalled();
  });

  it('uses the current rol instead of the rol saved in an old token', async () => {
    authService.perfil.mockResolvedValueOnce({
      id: 'user-uuid',
      correo: 'admin@flywise.com',
      rol: 'OPERATOR',
    });
    const user = await strategy.validate(
      { headers: { authorization: 'Bearer old.token' } },
      { sub: 'user-uuid', correo: 'admin@flywise.com', rol: 'ADMIN' },
    );
    expect(user.rol).toBe('OPERATOR');
  });

  it('rejects tokens belonging to deleted accounts', async () => {
    authService.perfil.mockRejectedValueOnce(new NotFoundException());
    await expect(
      strategy.validate(
        { headers: { authorization: 'Bearer old.token' } },
        { sub: 'user-uuid', correo: 'admin@flywise.com' },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('should validate and return user payload when token is activa', async () => {
    const mockReq = {
      headers: {
        authorization: 'Bearer activa.valid.token',
      },
    };
    const payload = {
      sub: 'user-uuid',
      correo: 'admin@flywise.com',
      rol: 'ADMIN' as const,
    };

    const result = await strategy.validate(mockReq, payload);
    expect(result).toEqual({
      id: 'user-uuid',
      correo: 'admin@flywise.com',
      rol: 'ADMIN',
    });
  });

  it('should throw UnauthorizedException when token is revoked in redis', async () => {
    authService.tokenRevocado.mockResolvedValueOnce(true);
    const mockReq = {
      headers: {
        authorization: 'Bearer revoked.token',
      },
    };
    const payload = {
      sub: 'user-uuid',
      correo: 'admin@flywise.com',
      rol: 'ADMIN' as const,
    };

    await expect(strategy.validate(mockReq, payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
