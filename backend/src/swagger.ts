import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Publica la referencia interactiva de la API en `/api/docs`. */
export function configurarSwagger(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('FlyWise API')
    .setDescription('Referencia de consultas, usuarios y cargas de datos.')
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
    )
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, config),
  );
}
