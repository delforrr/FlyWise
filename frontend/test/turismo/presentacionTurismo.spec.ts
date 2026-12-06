import { describe, expect, it } from 'vitest';
import {
  estadoBloque,
  indiceFicha,
  mensajeErrorFicha,
  normalizarIata,
  periodoEvento,
  periodoLlegadas,
  puntosAtracciones,
  tipoEvento,
} from '../../app/features/turismo/utils/presentacionTurismo';
import { fichaFixture } from './fixtures';

describe('presentación del módulo turístico', () => {
  it('el índice sigue las secciones de la guía y agrega el mapa solo si hay puntos', () => {
    expect(indiceFicha(fichaFixture()).map(e => e.id)).toEqual([
      'resumen', 'mapa', 'seccion-ver', 'seccion-seguridad', 'datos', 'eventos', 'llegar',
    ]);
    expect(indiceFicha(fichaFixture({ guia: null })).map(e => e.id)).toEqual([
      'resumen', 'guia', 'datos', 'eventos', 'llegar',
    ]);
  });

  it('el mapa usa solo los listados con coordenadas', () => {
    expect(puntosAtracciones(fichaFixture().guia)).toEqual([
      { nombre: 'Cabildo', descripcion: null, seccion: 'Ver', lat: -34.6, lon: -58.37 },
    ]);
    expect(puntosAtracciones(null)).toEqual([]);
  });

  it('cada bloque distingue carga, error de su fuente, vacío y listo', () => {
    const ficha = fichaFixture({ errores: ['eventos'] });
    expect(estadoBloque(null, 'datos', false)).toBe('cargando');
    expect(estadoBloque(ficha, 'eventos', true)).toBe('error');
    expect(estadoBloque(ficha, 'llegadas', true)).toBe('vacio');
    expect(estadoBloque(ficha, 'datos', false)).toBe('listo');
  });

  it('las fechas de eventos inválidas no rompen el texto', () => {
    expect(periodoEvento({ desde: '2026-11-03T12:00:00Z', hasta: '2026-11-05T12:00:00Z' })).toMatch(/3 nov 2026 – 5 nov 2026/);
    expect(periodoEvento({ desde: '2026-11-03T12:00:00Z', hasta: null })).toMatch(/^3 nov 2026$/);
    expect(periodoEvento({ desde: 'basura', hasta: 'basura' })).toBe('—');
  });

  it('nombra el período de puntualidad y los tipos de evento', () => {
    expect(periodoLlegadas('2026-10')).toBe('octubre de 2026');
    expect(periodoLlegadas(null)).toBeNull();
    expect(periodoLlegadas('2026-13')).toBeNull();
    expect(tipoEvento('TC').nombre).toBe('Ciclón tropical');
    expect(tipoEvento('ZZ').nombre).toBe('Evento');
  });

  it('traduce los errores HTTP de la ficha y normaliza el IATA de la URL', () => {
    expect(mensajeErrorFicha({ statusCode: 404 })).toMatch(/No encontramos/);
    expect(mensajeErrorFicha({ statusCode: 409 })).toMatch(/más de un aeropuerto/);
    expect(mensajeErrorFicha(new Error('red'))).toMatch(/Probá de nuevo/);
    expect(normalizarIata(' eze ')).toBe('EZE');
    expect(normalizarIata(['EZE'])).toBeNull();
    expect(normalizarIata('EZEE')).toBeNull();
  });
});
