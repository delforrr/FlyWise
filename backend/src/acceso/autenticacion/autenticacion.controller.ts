import { ConfigService } from '@nestjs/config';
import type {
  Request as ExpressRequest,
  Response,
  CookieOptions,
} from 'express';
import {
  Controller,
  UseGuards,
  Get,
  Post,
  Request,
  Headers,
  HttpStatus,
  HttpCode,
  Body,
  Res,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { IniciarSesionDto } from './dto/iniciar-sesion.dto.js';
import {
  ApiTags,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { LocalAuthGuard } from './local-auth.guard.js';
import { JwtAuthGuard } from '../../common/seguridad/jwt-auth.guard.js';
import { AutenticacionService } from './autenticacion.service.js';
import { UsuarioActual } from '../../common/seguridad/usuario-actual.decorator.js';
import { UsuarioDto } from '../usuarios/dto/usuario.dto.js';
import { ApiErroresPublicos } from '../../common/documentacion/respuestas-api.js';

@ApiTags('Autenticación')
@ApiErroresPublicos()
@Controller('autenticacion')
export class AutenticacionController {
  constructor(
    private readonly authService: AutenticacionService,
    private readonly config: ConfigService,
  ) {}

  private opcionesCookie(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.get('NODE_ENV') === 'production',
      sameSite: 'lax',
      path: '/',
    };
  }

  private verificarOrigen(req: ExpressRequest, requireHeader = true) {
    const origen = req.headers.origin;
    if (
      (requireHeader && req.headers['x-flywise-session'] !== '1') ||
      req.headers['sec-fetch-site'] === 'cross-site' ||
      (origen &&
        origen !== this.config.get('CORS_ORIGIN', 'http://localhost:3000') &&
        origen !== `${req.protocol}://${req.headers.host}`)
    ) {
      throw new ForbiddenException('Origen de sesión no permitido.');
    }
  }

  private cookieRefresco(req: ExpressRequest) {
    return req.headers.cookie
      ?.split(';')
      .map((value) => value.trim())
      .find((value) => value.startsWith('refresh_token='))
      ?.slice('refresh_token='.length);
  }

  private enviarSesion(
    res: Response,
    session: Pick<
      Awaited<ReturnType<AutenticacionService['crearSesion']>>,
      'refreshToken' | 'remember' | 'expiresAt' | 'response'
    >,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    res.cookie('refresh_token', session.refreshToken, {
      ...this.opcionesCookie(),
      ...(session.remember
        ? { maxAge: Math.max(0, session.expiresAt - Date.now()) }
        : {}),
    });
    return session.response;
  }

  // El límite va antes de validar credenciales: los intentos fallidos también cuentan.
  @UseGuards(ThrottlerGuard, LocalAuthGuard)
  @Post('/iniciar-sesion')
  @ApiOperation({
    summary: 'Autentica a un usuario y genera un token de acceso JWT',
  })
  @ApiBody({ type: IniciarSesionDto })
  @ApiResponse({
    status: 200,
    description: 'Autenticación exitosa. Retorna el token de acceso.',
  })
  @ApiResponse({
    status: 401,
    description: 'Credenciales inválidas.',
  })
  @HttpCode(HttpStatus.OK)
  async iniciarSesion(
    @UsuarioActual() user: UsuarioDto,
    @Body() body: IniciarSesionDto,
    @Request() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.verificarOrigen(req, false);
    const session = await this.authService.crearSesion(
      user,
      body.remember ?? false,
      this.cookieRefresco(req),
    );
    return this.enviarSesion(res, session);
  }

  @ApiHeader({
    name: 'X-FlyWise-Session',
    required: true,
    schema: { default: '1' },
  })
  @Get('/sesion')
  @ApiResponse({
    status: 200,
    type: UsuarioDto,
    description: 'Usuario de la sesión',
  })
  @ApiOperation({
    summary: 'Consulta el usuario de la sesión actual',
  })
  async sesion(
    @Request() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.verificarOrigen(req);
    res.setHeader('Cache-Control', 'no-store');
    return this.authService.sesion(this.cookieRefresco(req));
  }

  @ApiHeader({
    name: 'X-FlyWise-Session',
    required: true,
    schema: { default: '1' },
  })
  @UseGuards(ThrottlerGuard)
  @Post('/renovar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Renueva la sesión y el token de acceso' })
  async refrescar(
    @Request() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.verificarOrigen(req);
    res.setHeader('Cache-Control', 'no-store');
    try {
      return this.enviarSesion(
        res,
        await this.authService.refrescar(this.cookieRefresco(req)),
      );
    } catch (cause: unknown) {
      if (cause instanceof UnauthorizedException)
        res.clearCookie('refresh_token', this.opcionesCookie());
      throw cause;
    }
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('/perfil')
  @ApiOperation({
    summary: 'Obtiene el perfil del usuario actualmente autenticado',
  })
  @ApiResponse({
    status: 200,
    description: 'Perfil del usuario autenticado.',
    type: UsuarioDto,
  })
  @ApiResponse({
    status: 401,
    description: 'No autorizado - Token JWT inválido o no provisto.',
  })
  perfil(@UsuarioActual() user: UsuarioDto): UsuarioDto {
    return user;
  }

  @ApiHeader({
    name: 'X-FlyWise-Session',
    required: true,
    schema: { default: '1' },
  })
  @Post('/cerrar-sesion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cierra la sesión' })
  async cerrarSesion(
    @Headers('authorization') authHeader: string | undefined,
    @Request() req: ExpressRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.verificarOrigen(req);
    await this.authService.cerrarSesion(
      authHeader?.replace(/^Bearer\s+/i, '').trim(),
      this.cookieRefresco(req),
    );
    res.setHeader('Cache-Control', 'no-store');
    res.clearCookie('refresh_token', this.opcionesCookie());
    return { message: 'Sesión cerrada exitosamente. Token invalidado.' };
  }
}
