import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import type { Response } from 'express';
import { RedisService } from '../redis/redis.service.js';
import { SaludRepository } from './salud.repository.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Sistema')
@ApiErroresPublicos()
@Controller('salud')
export class SaludController {
  constructor(
    private readonly repository: SaludRepository,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Consulta la disponibilidad general',
  })
  @ApiResponse({
    status: 200,
    description: 'Disponible.',
  })
  @ApiResponse({
    status: 503,
    description: 'Disponibilidad reducida.',
  })
  async verificar(@Res() res: Response) {
    let dbStatus = 'down';
    let redisStatus = 'down';

    try {
      await this.repository.comprobarBaseDatos();
      dbStatus = 'up';
    } catch {
      dbStatus = 'down';
    }

    try {
      const pong = await this.redis.ping();
      redisStatus = pong === 'PONG' ? 'up' : 'down';
    } catch {
      redisStatus = 'down';
    }

    const isHealthy = dbStatus === 'up' && redisStatus === 'up';
    const statusCode = isHealthy
      ? HttpStatus.OK
      : HttpStatus.SERVICE_UNAVAILABLE;

    return res.status(statusCode).json({
      estado: isHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      services: {
        database: dbStatus,
        redis: redisStatus,
      },
    });
  }
}
