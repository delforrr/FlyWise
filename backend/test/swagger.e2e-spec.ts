import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { OpenAPIObject } from '@nestjs/swagger';
import { AppModule } from '../src/app.module.js';
import { crearDocumentoSwagger } from '../src/swagger.js';

type Operacion = {
  summary?: string;
  tags?: string[];
  security?: unknown[];
  responses: Record<string, unknown>;
};

const METODOS = ['get', 'post', 'put', 'patch', 'delete'] as const;

function operaciones(documento: OpenAPIObject) {
  return Object.entries(documento.paths).flatMap(([ruta, item]) =>
    METODOS.flatMap((metodo) => {
      const operacion = (item as Record<string, Operacion | undefined>)[metodo];
      return operacion
        ? [{ clave: `${metodo.toUpperCase()} ${ruta}`, ...operacion }]
        : [];
    }),
  );
}

describe('Documentación OpenAPI (e2e)', () => {
  let app: INestApplication;
  let documento: OpenAPIObject;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    documento = crearDocumentoSwagger(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('describe cada operación con un resumen', () => {
    const sinResumen = operaciones(documento)
      .filter((o) => !o.summary?.trim())
      .map((o) => o.clave);
    expect(sinResumen).toEqual([]);
  });

  it('agrupa cada operación en un único tag de los declarados, y usa todos', () => {
    const declarados = (documento.tags ?? []).map((t) => t.name);
    const lista = operaciones(documento);
    const fueraDeLista = lista
      .filter((o) => o.tags?.length !== 1 || !declarados.includes(o.tags[0]))
      .map((o) => `${o.clave} ${JSON.stringify(o.tags)}`);
    expect(fueraDeLista).toEqual([]);
    const usados = new Set(lista.flatMap((o) => o.tags ?? []));
    expect(declarados.filter((t) => !usados.has(t))).toEqual([]);
  });

  it('documenta 401 en las operaciones con token, y 403 en las que exigen rol', () => {
    const conToken = operaciones(documento).filter((o) => o.security?.length);
    expect(
      conToken.filter((o) => !o.responses['401']).map((o) => o.clave),
    ).toEqual([]);
    // Autenticación solo pide sesión: no restringe por rol.
    const conRol = conToken.filter((o) => o.tags?.[0] !== 'Autenticación');
    expect(
      conRol.filter((o) => !o.responses['403']).map((o) => o.clave),
    ).toEqual([]);
  });
});
