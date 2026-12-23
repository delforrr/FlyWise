import { FiltroExcepcionesHttp } from './http-exception.filter.js';
import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';

describe('FiltroExcepcionesHttp', () => {
  let filter: FiltroExcepcionesHttp;

  beforeEach(() => {
    filter = new FiltroExcepcionesHttp();
  });

  it('should format HttpException correctly', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/test', method: 'GET' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(
      new HttpException('Not Found', HttpStatus.NOT_FOUND),
      mockHost,
    );

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.NOT_FOUND,
        path: '/api/test',
        message: 'Not Found',
      }),
    );
  });

  it('conserva los errores por campo de una validación', () => {
    const mockJson = jest.fn();
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: () => ({ json: mockJson }) }),
        getRequest: () => ({ url: '/api/usuarios', method: 'POST' }),
      }),
    } as unknown as ArgumentsHost;
    const errores = { correo: ['Debe tener formato de correo'] };
    filter.catch(
      new BadRequestException({
        message: ['Debe tener formato de correo'],
        error: 'Bad Request',
        errores,
      }),
      mockHost,
    );
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, errores }),
    );
  });

  it.each([
    ['sin campo error', new UnauthorizedException()],
    ['con cuerpo de texto', new HttpException('Unauthorized', 401)],
  ])(
    'un 401 %s se nombra por su estado y no como un 500',
    (_caso, excepcion) => {
      const mockJson = jest.fn();
      const mockHost = {
        switchToHttp: () => ({
          getResponse: () => ({ status: () => ({ json: mockJson }) }),
          getRequest: () => ({ url: '/api/privado', method: 'GET' }),
        }),
      } as unknown as ArgumentsHost;
      filter.catch(excepcion, mockHost);
      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Unauthorized',
        }),
      );
    },
  );

  it('should handle unhandled internal server errors', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/crash', method: 'POST' }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(new Error('Unexpected DB crash'), mockHost);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        path: '/api/crash',
      }),
    );
  });
});
