import { applyDecorators } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiServiceUnavailableResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

/** Cuerpo de todo error HTTP, tal como lo arma `FiltroExcepcionesHttp`. */
export class ErrorApiDto {
  @ApiProperty({ example: 400 })
  statusCode!: number;
  @ApiProperty({ example: '2026-12-12T15:04:05.000Z' })
  timestamp!: string;
  @ApiProperty({ example: '/api/aeropuertos/cercanos?lat=abc' })
  path!: string;
  @ApiProperty({ example: 'Bad Request' })
  error!: string;
  @ApiProperty({
    description: 'Texto del error; en validaciones, la lista de mensajes.',
    oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }],
    example: ['Debe ser un número.'],
  })
  message!: string | string[];
  @ApiPropertyOptional({
    description: 'Mensajes por campo, solo en errores de validación.',
    example: { lat: ['Debe ser un número.'] },
  })
  errores?: Record<string, string[]>;
  @ApiPropertyOptional({
    description:
      'Ejecución que impide la acción, en los 409 de cargas concurrentes.',
    format: 'uuid',
  })
  ejecucionId?: string;
}

const invalida = ApiBadRequestResponse({
  description:
    'Parámetros o cuerpo inválidos; `errores` detalla el problema de cada campo.',
  type: ErrorApiDto,
});

/** Para controladores públicos: todo parámetro pasa por el ValidationPipe global. */
export const ApiErroresPublicos = () => applyDecorators(invalida);

/** Para rutas que resuelven la ciudad de un código IATA (módulo turístico). */
export const ApiCiudadDeAeropuerto = () =>
  applyDecorators(
    ApiNotFoundResponse({
      description: 'No hay aeropuerto con ese código.',
      type: ErrorApiDto,
    }),
    ApiConflictResponse({
      description: 'El código corresponde a más de un aeropuerto.',
      type: ErrorApiDto,
    }),
  );

/** La fuente externa que respalda la ruta no respondió. */
export const ApiFuenteNoDisponible = (fuente: string) =>
  ApiServiceUnavailableResponse({
    description: `${fuente} no respondió; reintentar más tarde.`,
    type: ErrorApiDto,
  });

/** Disparos de carga: la admisión rechaza una segunda ejecución activa de la misma fuente. */
export const ApiCargaEnCurso = () =>
  ApiConflictResponse({
    description:
      'Ya hay una carga activa que lo impide; `ejecucionId` la identifica.',
    type: ErrorApiDto,
  });

/** Para controladores con `JwtAuthGuard` y `RolesGuard`: token, rol y validación. */
export const ApiAccesoAdministrativo = () =>
  applyDecorators(
    ApiBearerAuth(),
    invalida,
    ApiUnauthorizedResponse({
      description: 'Falta el token de acceso, es inválido o venció.',
      type: ErrorApiDto,
    }),
    ApiForbiddenResponse({
      description: 'El rol del usuario no tiene permiso para esta operación.',
      type: ErrorApiDto,
    }),
  );
