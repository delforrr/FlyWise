import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Tags de la referencia, en el orden en que se muestran; cada controlador usa uno. */
const TAGS: readonly [nombre: string, descripcion: string][] = [
  ['Catálogo', 'Aeropuertos, aerolíneas, países y rutas (público).'],
  [
    'Métricas OTP-15',
    'Puntualidad, cancelaciones y demora por ruta y aerolínea (público).',
  ],
  [
    'Destinos',
    'Ficha turística, itinerario y precios orientativos por ciudad (público).',
  ],
  [
    'Autenticación',
    'Inicio y cierre de sesión, renovación del token y perfil.',
  ],
  ['Usuarios', 'Alta y gestión de usuarios administrativos (ADMIN).'],
  [
    'Catálogo: administración',
    'Edición manual del catálogo (ADMIN u OPERATOR).',
  ],
  [
    'Ingesta',
    'Servicios de carga, ejecuciones, monitoreo y métricas del sistema.',
  ],
  ['Fuente: BTS', 'Carga mensual de puntualidad de EE. UU. (ADMIN).'],
  [
    'Fuente: OAG',
    'Carga mensual por muestreo de rutas fuera de EE. UU. (ADMIN).',
  ],
  ['Fuente: ANAC Argentina', 'Movimientos de aeropuertos argentinos (ADMIN).'],
  ['Fuente: ANAC Brasil', 'Vuelos regulares de Brasil, VRA (ADMIN).'],
  [
    'Fuente: EUROCONTROL',
    'Indicadores oficiales de aeropuertos y de la red europea, sin recalcular OTP (ADMIN).',
  ],
  [
    'Fuentes: correspondencias',
    'Identificadores de fuentes sin aeropuerto del catálogo (ADMIN).',
  ],
  ['Sistema', 'Estado de PostgreSQL y Redis.'],
];

/** Documento OpenAPI de la aplicación ya inicializada. */
export function crearDocumentoSwagger(app: INestApplication) {
  const builder = new DocumentBuilder()
    .setTitle('FlyWise API')
    .setDescription(
      'Consultas públicas de rutas, puntualidad OTP-15 y destinos; administración del catálogo, ' +
        'usuarios y cargas de datos. Formato de errores, roles y flujos largos: docs/api.md del repositorio.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'JWT',
        description:
          'Pegá únicamente el valor de accessToken obtenido en POST /api/autenticacion/iniciar-sesion, sin comillas ni el prefijo Bearer. Swagger agrega el prefijo automáticamente.',
      },
      'bearer',
    );
  for (const [nombre, descripcion] of TAGS) builder.addTag(nombre, descripcion);
  return SwaggerModule.createDocument(app, builder.build());
}

/** Publica la referencia interactiva de la API en `/api/docs`. */
export function configurarSwagger(app: INestApplication) {
  SwaggerModule.setup('api/docs', app, crearDocumentoSwagger(app));
}
