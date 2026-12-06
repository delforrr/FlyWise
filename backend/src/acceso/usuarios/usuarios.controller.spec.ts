import { Test, TestingModule } from '@nestjs/testing';
import { UsuariosController } from './usuarios.controller.js';
import { UsuariosService } from './usuarios.service.js';
import { UsuarioDto } from './dto/usuario.dto.js';
import { CrearUsuarioDto } from './dto/crear-usuario.dto.js';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto.js';

describe('UsuariosController', () => {
  let controller: UsuariosController;
  let userService: jest.Mocked<UsuariosService>;

  const mockUserDto: UsuarioDto = {
    id: 'd3b07384-d113-4a69-8d7b-9907f7b3b9b9',
    correo: 'admin@flywise.com',
    rol: 'ADMIN',
  };

  const actor = { id: 'actor', rol: 'ADMIN' as const };

  beforeEach(async () => {
    const mockService = {
      listar: jest.fn().mockResolvedValue([mockUserDto]),
      buscarPorId: jest.fn().mockResolvedValue(mockUserDto),
      crear: jest.fn().mockResolvedValue(mockUserDto),
      actualizar: jest.fn().mockResolvedValue(mockUserDto),
      eliminar: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsuariosController],
      providers: [
        {
          provide: UsuariosService,
          useValue: mockService,
        },
      ],
    }).compile();

    controller = module.get<UsuariosController>(UsuariosController);
    userService = module.get(UsuariosService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('listar', () => {
    it('should return all usuarios', async () => {
      const result = await controller.listar();
      expect(userService.listar).toHaveBeenCalledTimes(1);
      expect(result).toEqual([mockUserDto]);
    });
  });

  describe('buscarPorId', () => {
    it('should return a user by id', async () => {
      const result = await controller.buscarPorId(mockUserDto.id);
      expect(userService.buscarPorId).toHaveBeenCalledWith(mockUserDto.id);
      expect(result).toEqual(mockUserDto);
    });
  });

  describe('crear', () => {
    it('should create and return a new user', async () => {
      const createDto: CrearUsuarioDto = {
        correo: 'new@flywise.com',
        password: 'password123',
      };
      const result = await controller.crear(createDto);
      expect(userService.crear).toHaveBeenCalledWith(createDto);
      expect(result).toEqual(mockUserDto);
    });
  });

  describe('actualizar', () => {
    it('should update and return the user', async () => {
      const updateDto: ActualizarUsuarioDto = {
        correo: 'updated@flywise.com',
      };
      const result = await controller.actualizar(mockUserDto.id, updateDto);
      expect(userService.actualizar).toHaveBeenCalledWith(
        mockUserDto.id,
        updateDto,
      );
      expect(result).toEqual(mockUserDto);
    });
  });

  describe('eliminar', () => {
    it('should call deleteUser on the service', async () => {
      await controller.eliminar(mockUserDto.id, actor);
      expect(userService.eliminar).toHaveBeenCalledWith(mockUserDto.id, actor);
    });
  });
});
