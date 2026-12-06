import { Test, TestingModule } from '@nestjs/testing';
import { SaludController } from './salud.controller.js';
import { SaludRepository } from './salud.repository.js';
import { RedisService } from '../redis/redis.service.js';
import { HttpStatus } from '@nestjs/common';
import { Response } from 'express';

describe('SaludController', () => {
  let controller: SaludController;
  let repository: { comprobarBaseDatos: jest.Mock };
  let redisService: { ping: jest.Mock };

  beforeEach(async () => {
    repository = { comprobarBaseDatos: jest.fn().mockResolvedValue(undefined) };
    redisService = {
      ping: jest.fn().mockResolvedValue('PONG'),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SaludController],
      providers: [
        { provide: SaludRepository, useValue: repository },
        { provide: RedisService, useValue: redisService },
      ],
    }).compile();

    controller = module.get<SaludController>(SaludController);
  });

  it('should return 200 OK when both DB and Redis are up', async () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockRes = { status: mockStatus } as unknown as Response;

    await controller.verificar(mockRes);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.OK);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: 'ok',
        services: { database: 'up', redis: 'up' },
      }),
    );
  });

  it('should return 503 SERVICE_UNAVAILABLE when DB fails', async () => {
    repository.comprobarBaseDatos.mockRejectedValue(
      new Error('Connection lost'),
    );

    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockRes = { status: mockStatus } as unknown as Response;

    await controller.verificar(mockRes);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        estado: 'degraded',
        services: { database: 'down', redis: 'up' },
      }),
    );
  });
});
