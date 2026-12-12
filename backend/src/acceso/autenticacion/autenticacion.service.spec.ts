import { SesionesRefrescoService } from './sesiones-refresco.service.js';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AutenticacionService } from './autenticacion.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { RedisService } from '../../infraestructura/redis/redis.service.js';
import { Usuario } from '../usuarios/usuario.js';
import { UsuarioDto } from '../usuarios/dto/usuario.dto.js';

describe('AutenticacionService', () => {
  let service: AutenticacionService;
  let usersService: jest.Mocked<UsuariosService>;
  let jwtService: jest.Mocked<JwtService>;
  let sessions: jest.Mocked<SesionesRefrescoService>;
  let redisService: jest.Mocked<RedisService>;

  const mockUser: Usuario = {
    id: 'd3b07384-d113-4a69-8d7b-9907f7b3b9b9',
    correo: 'admin@flywise.com',
    hashContrasena: '',
    rol: 'ADMIN',
    creadoEn: '2026-10-24 00:00:00' as Usuario['creadoEn'],
    actualizadoEn: '2026-10-24 00:00:00' as Usuario['actualizadoEn'],
  };

  const mockUserDto: UsuarioDto = {
    id: 'd3b07384-d113-4a69-8d7b-9907f7b3b9b9',
    correo: 'admin@flywise.com',
    rol: 'ADMIN',
  };

  beforeEach(async () => {
    mockUser.hashContrasena = await bcrypt.hash('secretPassword', 10);

    const mockUsersService = {
      buscarPorCorreo: jest.fn(),
      renovarHash: jest.fn().mockResolvedValue(undefined),
      crear: jest.fn(),
      buscarPorId: jest.fn().mockResolvedValue(mockUserDto),
    };

    const mockJwtService = {
      verify: jest
        .fn()
        .mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 }),
      sign: jest.fn().mockReturnValue('mocked.jwt.token'),
      decode: jest
        .fn()
        .mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 }),
    };

    const mockRedisService = {
      set: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockResolvedValue(null),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutenticacionService,
        {
          provide: SesionesRefrescoService,
          useValue: {
            inspect: jest.fn().mockResolvedValue({ sub: mockUserDto.id }),
            rotate: jest.fn().mockResolvedValue({ sessionId: 'session-1' }),
            revoke: jest.fn(),
            revokeId: jest.fn(),
            isActive: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: UsuariosService,
          useValue: mockUsersService,
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: RedisService,
          useValue: mockRedisService,
        },
      ],
    }).compile();

    service = module.get<AutenticacionService>(AutenticacionService);
    usersService = module.get(UsuariosService);
    jwtService = module.get(JwtService);
    redisService = module.get(RedisService);
    sessions = module.get(SesionesRefrescoService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('validarUsuario', () => {
    it('should return user without password when credentials are valid', async () => {
      usersService.buscarPorCorreo.mockResolvedValue(mockUser);

      const result = await service.validarUsuario(
        'admin@flywise.com',
        'secretPassword',
      );
      expect(result).toEqual({
        id: mockUser.id,
        correo: 'admin@flywise.com',
        rol: 'ADMIN',
        creadoEn: new Date('2026-10-24T00:00:00Z'),
      });
      expect(result).not.toHaveProperty('hashContrasena');
    });

    it('should return null when password does not match', async () => {
      usersService.buscarPorCorreo.mockResolvedValue(mockUser);

      const result = await service.validarUsuario(
        'admin@flywise.com',
        'wrongPassword',
      );
      expect(result).toBeNull();
    });

    it('should return null when user is not found', async () => {
      usersService.buscarPorCorreo.mockResolvedValue(null);

      const result = await service.validarUsuario('unknown@flywise.com', 'any');
      expect(result).toBeNull();
    });

    it('renueva al costo vigente el hash de una contraseña correcta', async () => {
      usersService.buscarPorCorreo.mockResolvedValue(mockUser);
      await service.validarUsuario('admin@flywise.com', 'secretPassword');
      expect(usersService.renovarHash).toHaveBeenCalledWith(
        mockUser.id,
        'secretPassword',
      );
    });

    it('no renueva con una contraseña incorrecta y entra aunque renovar falle', async () => {
      usersService.buscarPorCorreo.mockResolvedValue(mockUser);
      await service.validarUsuario('admin@flywise.com', 'wrongPassword');
      expect(usersService.renovarHash).not.toHaveBeenCalled();
      usersService.renovarHash.mockRejectedValueOnce(new Error('sin base'));
      await expect(
        service.validarUsuario('admin@flywise.com', 'secretPassword'),
      ).resolves.toMatchObject({ id: mockUser.id });
    });
  });

  describe('emitirAcceso', () => {
    it('should sign a JWT token with username and sub payload', () => {
      const result = service.emitirAcceso(mockUserDto);

      expect(jwtService.sign).toHaveBeenCalledWith(
        {
          sub: mockUserDto.id,
          correo: mockUserDto.correo,
          rol: mockUserDto.rol,
        },
        expect.objectContaining({
          audience: 'access',
          jwtid: expect.any(String),
        }),
      );
      // Sin vencimiento propio: rige el de JwtModule, configurado con JWT_EXPIRES_IN.
      expect(jwtService.sign.mock.calls[0][1]).not.toHaveProperty('expiresIn');
      expect(result).toEqual({
        access_token: 'mocked.jwt.token',
        accessToken: 'mocked.jwt.token',
        token_type: 'bearer',
        user: {
          id: mockUserDto.id,
          correo: mockUserDto.correo,
          rol: mockUserDto.rol,
        },
      });
    });
  });

  describe('perfil', () => {
    it('should return the user profile by id', async () => {
      const result = await service.perfil(mockUserDto.id);
      expect(usersService.buscarPorId).toHaveBeenCalledWith(mockUserDto.id);
      expect(result).toEqual(mockUserDto);
    });
  });

  describe('refrescar', () => {
    it('no consume el refresh token si falla temporalmente la base de datos', async () => {
      usersService.buscarPorId.mockRejectedValueOnce(
        new Error('DB unavailable'),
      );
      await expect(service.refrescar('refresh-token')).rejects.toThrow(
        'DB unavailable',
      );
      expect(sessions.rotate).not.toHaveBeenCalled();
      expect(sessions.revoke).not.toHaveBeenCalled();
    });
    it('revoca la sesión si se eliminó la cuenta y usa los datos actuales al renovar', async () => {
      usersService.buscarPorId.mockRejectedValueOnce(new NotFoundException());
      await expect(service.refrescar('refresh-token')).rejects.toThrow(
        'cuenta',
      );
      expect(sessions.revoke).toHaveBeenCalledWith('refresh-token');
      expect(sessions.rotate).not.toHaveBeenCalled();
      const response = await service.refrescar('refresh-token');
      expect(response.response.user).toEqual(mockUserDto);
      expect(jwtService.sign).toHaveBeenLastCalledWith(
        expect.objectContaining({ sid: 'session-1' }),
        expect.any(Object),
      );
    });
  });

  describe('logout & isTokenRevoked', () => {
    it('fails closed if Redis cannot verify or revoke a token', async () => {
      redisService.get.mockRejectedValueOnce(new Error('Redis unavailable'));
      await expect(service.tokenRevocado('sample.token')).rejects.toThrow(
        'verificar',
      );
      redisService.set.mockRejectedValueOnce(new Error('Redis unavailable'));
      await expect(service.cerrarSesion('sample.token')).rejects.toThrow(
        'revocar',
      );
    });

    it('should store revoked token in redis with TTL', async () => {
      await service.cerrarSesion('sample.token');
      expect(redisService.set).toHaveBeenCalledWith(
        'blacklist:sample.token',
        'revoked',
        expect.any(Number),
      );
    });

    it('should return true if token is in redis blacklist', async () => {
      redisService.get.mockResolvedValueOnce('revoked');
      const isRevoked = await service.tokenRevocado('sample.token');
      expect(isRevoked).toBe(true);
    });

    it('should return false if token is not in redis blacklist', async () => {
      redisService.get.mockResolvedValueOnce(null);
      const isRevoked = await service.tokenRevocado('sample.token');
      expect(isRevoked).toBe(false);
    });
  });
});
