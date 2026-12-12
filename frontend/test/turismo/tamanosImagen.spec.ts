import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// @nuxt/image no entiende la sintaxis HTML de `sizes` («(min-width: …) 50vw») ni un «100vw»
// suelto: los toma como un breakpoint de 1px y pide imágenes de 1 o 2 px de ancho. Cada
// valor debe ser «<px>» o «<breakpoint>:<px|vw>».
const carpeta = join(__dirname, '../../app/features/turismo/components');
const VALOR = /^(\d+px|(sm|md|lg|xl|2xl):\d+(px|vw))$/;

describe('sizes de NuxtImg', () => {
  it('usan la sintaxis de breakpoints de @nuxt/image', () => {
    const encontrados: string[] = [];
    for (const archivo of readdirSync(carpeta).filter((a) => a.endsWith('.vue'))) {
      const texto = readFileSync(join(carpeta, archivo), 'utf8');
      for (const [, valor] of texto.matchAll(/\bsizes="([^"]+)"/g)) encontrados.push(valor!);
    }
    expect(encontrados.length).toBeGreaterThan(0);
    for (const valor of encontrados) {
      // Los `:sizes` dinámicos traen cadenas entre comillas simples: se validan esas.
      const cadenas = valor.includes("'") ? [...valor.matchAll(/'([^']+)'/g)].map((m) => m[1]!) : [valor];
      for (const cadena of cadenas) {
        for (const parte of cadena.trim().split(/\s+/)) expect(parte, `${cadena}`).toMatch(VALOR);
      }
    }
  });
});
