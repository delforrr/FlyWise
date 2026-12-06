import { Test, TestingModule } from '@nestjs/testing';
import { UsuariosService } from './usuarios.service.js';
import { UsuariosRepository } from './usuarios.repository.js';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import {
  mockBloqueo,
  mockCollection,
} from '../../../test/helpers/prisma-mock.js';

// Ejercita el service junto con su repositorio real sobre una base simulada.
describe('UsuariosService', () => {
  let service: UsuariosService;
  let prisma: {
    models: { Usuario: ReturnType<typeof mockCollection> };
    db: { transaction: jest.Mock };
  };

  const admin = { id: 'admin-actor', rol: 'ADMIN' as const };

  const mockUserEntity = {
    id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    correo: 'admin@flywise.com',
    hashContrasena: '$2b$10$mockedpasswordhash',
    rol: 'ADMIN',
    creadoEn: '2026-09-01 00:00:00',
    actualizadoEn: '2026-09-01 00:00:00',
  };

  beforeEach(async () => {
    const Usuario = mockCollection();
    const tx = {
      ...mockBloqueo(),
      orm: { public: { Usuario } },
    };
    prisma = {
      models: { Usuario },
      db: {
        transaction: jest.fn((work: (t: typeof tx) => unknown) => work(tx)),
      },
    };
    Usuario.aggregate.mockResolvedValue({ total: 2 });
    prisma.models.Usuario.all.mockResolvedValue([mockUserEntity]);
    prisma.models.Usuario.create.mockResolvedValue(mockUserEntity);
    prisma.models.Usuario.update.mockResolvedValue({
      ...mockUserEntity,
      correo: 'updated@flywise.com',
    });
    prisma.models.Usuario.delete.mockResolvedValue(mockUserEntity);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuariosService,
        UsuariosRepository,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<UsuariosService>(UsuariosService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('crear', () => {
    it('returns a conflict if another request registers the same correo first', async () => {
      prisma.models.Usuario.first.mockResolvedValue(null);
      prisma.models.Usuario.create.mockRejectedValueOnce(
        Object.assign(new Error('Duplicate correo'), { sqlState: '23505' }),
      );
      await expect(
        service.crear({
          correo: 'race@example.test',
          password: 'password123',
        }),
      ).rejects.toThrow(ConflictException);
    });
    it('should create a user successfully with hashed password', async () => {
      prisma.models.Usuario.first.mockResolvedValue(null);
      const result = await service.crear({
        correo: 'test@flywise.com',
        password: 'password123',
      });

      expect(prisma.models.Usuario.create).toHaveBeenCalled();
      expect(result.correo).toBe('admin@flywise.com');
      expect(result.id).toBe(mockUserEntity.id);
    });

    it('should throw ConflictException if user correo already exists', async () => {
      prisma.models.Usuario.create.mockRejectedValueOnce(
        Object.assign(new Error('Duplicate correo'), { sqlState: '23505' }),
      );

      await expect(
        service.crear({
          correo: 'admin@flywise.com',
          password: 'password456',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('listar', () => {
    it('should return all usuarios', async () => {
      const usuarios = await service.listar();
      expect(prisma.models.Usuario.all).toHaveBeenCalled();
      expect(usuarios).toHaveLength(1);
      expect(usuarios[0].correo).toBe('admin@flywise.com');
    });
  });

  describe('buscarPorId', () => {
    it('should return user by id', async () => {
      prisma.models.Usuario.first.mockResolvedValue(mockUserEntity);
      const found = await service.buscarPorId(mockUserEntity.id);

      expect(found.id).toBe(mockUserEntity.id);
      expect(found.correo).toBe(mockUserEntity.correo);
    });

    it('should throw NotFoundException if user id does not exist', async () => {
      prisma.models.Usuario.first.mockResolvedValueOnce(null);
      await expect(service.buscarPorId('non-existent-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('actualizar', () => {
    it('returns a conflict when concurrent updates claim the same correo', async () => {
      prisma.models.Usuario.first
        .mockResolvedValueOnce(mockUserEntity)
        .mockResolvedValueOnce(null);
      prisma.models.Usuario.update.mockRejectedValueOnce(
        Object.assign(new Error('Duplicate correo'), { sqlState: '23505' }),
      );
      await expect(
        service.actualizar(mockUserEntity.id, { correo: 'race@example.test' }),
      ).rejects.toThrow(ConflictException);
    });
    it('should update user fields successfully', async () => {
      prisma.models.Usuario.first
        .mockResolvedValueOnce(mockUserEntity)
        .mockResolvedValueOnce(null);
      const updated = await service.actualizar(mockUserEntity.id, {
        correo: 'updated@flywise.com',
      });

      expect(prisma.models.Usuario.update).toHaveBeenCalled();
      expect(updated.correo).toBe('updated@flywise.com');
    });

    it('should throw NotFoundException if user to update is not found', async () => {
      prisma.models.Usuario.update.mockResolvedValueOnce(null);
      prisma.models.Usuario.first.mockResolvedValueOnce(null);
      await expect(
        service.actualizar('non-existent-uuid', { correo: 'x@flywise.com' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('eliminar', () => {
    it('should delete existing user successfully', async () => {
      prisma.models.Usuario.first.mockResolvedValue(mockUserEntity);
      await expect(
        service.eliminar(mockUserEntity.id, admin),
      ).resolves.not.toThrow();
      expect(prisma.models.Usuario.where).toHaveBeenCalledWith({
        id: mockUserEntity.id,
      });
    });

    it('should throw NotFoundException if user to delete does not exist', async () => {
      prisma.models.Usuario.delete.mockResolvedValueOnce(null);
      prisma.models.Usuario.first.mockResolvedValueOnce(null);
      await expect(
        service.eliminar('non-existent-uuid', admin),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('gestión por ADMIN', () => {
    it('crea operadores por defecto', async () => {
      await service.crear({
        correo: 'nuevo@example.test',
        password: 'password123',
      });
      expect(prisma.models.Usuario.create).toHaveBeenCalledWith(
        expect.objectContaining({ rol: 'OPERATOR' }),
      );
    });

    it('asciende una cuenta a ADMIN sin verificar el último administrador', async () => {
      prisma.models.Usuario.first.mockResolvedValue({
        ...mockUserEntity,
        rol: 'OPERATOR',
      });
      prisma.models.Usuario.aggregate.mockResolvedValue({ total: 1 });
      await service.actualizar(mockUserEntity.id, { rol: 'ADMIN' });
      expect(prisma.models.Usuario.update).toHaveBeenCalledWith(
        expect.objectContaining({ rol: 'ADMIN' }),
      );
      expect(prisma.models.Usuario.aggregate).not.toHaveBeenCalled();
    });
  });

  describe('continuidad administrativa', () => {
    it('no deja al sistema sin ADMIN al degradar o borrar al último', async () => {
      prisma.models.Usuario.first.mockResolvedValue(mockUserEntity);
      prisma.models.Usuario.aggregate.mockResolvedValue({ total: 1 });
      await expect(
        service.actualizar(mockUserEntity.id, { rol: 'OPERATOR' }),
      ).rejects.toThrow(ConflictException);
      await expect(service.eliminar(mockUserEntity.id, admin)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.models.Usuario.update).not.toHaveBeenCalled();
      expect(prisma.models.Usuario.delete).not.toHaveBeenCalled();
    });

    it('rechaza borrar la propia cuenta desde la API', async () => {
      await expect(service.eliminar(admin.id, admin)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.models.Usuario.delete).not.toHaveBeenCalled();
    });
  });
});
