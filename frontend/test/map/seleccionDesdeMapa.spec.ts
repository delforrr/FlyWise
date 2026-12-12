import { describe, expect, it } from 'vitest';
import { limitesDe, margenAdaptativo, margenGlobal } from '../../app/features/map/utils/camaraMapa';
import { cambioPorClic, objetoDelMapa } from '../../app/features/map/utils/seleccionDesdeMapa';
import type { Aeropuerto } from '../../app/shared/types/airport';
import type { FlightRoute } from '../../app/shared/types/route';

const aeropuerto = (id: string) => ({ id, iata: id.toUpperCase() }) as Aeropuerto;
const ruta = { origen: aeropuerto('eze'), destino: aeropuerto('mad') } as FlightRoute;

describe('selección desde el mapa', () => {
  it('reconoce rutas por su origen y el resto como aeropuertos', () => {
    expect(objetoDelMapa(ruta)).toEqual({ tipo: 'route', data: ruta });
    expect(objetoDelMapa(aeropuerto('eze'))).toEqual({ tipo: 'airport', data: aeropuerto('eze') });
    expect(objetoDelMapa(undefined)).toBeNull();
  });

  it('un clic en una ruta la elige completa', () => {
    expect(cambioPorClic({ tipo: 'route', data: ruta })).toEqual({ accion: 'ruta', origenId: 'eze', destinoId: 'mad' });
  });

  it('un clic en un aeropuerto completa origen y destino, quita el origen repetido y reinicia con ambos elegidos', () => {
    const clic = (id: string, origen?: string, destino?: string) => cambioPorClic({ tipo: 'airport', data: aeropuerto(id) }, origen, destino);
    expect(clic('eze')).toEqual({ accion: 'origen', id: 'eze' });
    expect(clic('eze', 'eze')).toEqual({ accion: 'origen' });
    expect(clic('mad', 'eze')).toEqual({ accion: 'destino', id: 'mad' });
    expect(clic('gru', 'eze', 'mad')).toEqual({ accion: 'origen', id: 'gru' });
  });

  it('un objeto sin código no cambia la selección', () => {
    expect(cambioPorClic({ tipo: 'airport', data: { id: 'x' } as Aeropuerto })).toBeNull();
  });
});

describe('márgenes de cámara', () => {
  it('reserva el panel lateral en escritorio y el cajón inferior en móviles', () => {
    expect(margenAdaptativo(1440)).toEqual({ top: 120, bottom: 90, left: 450, right: 70 });
    expect(margenAdaptativo(375)).toEqual({ top: 90, bottom: 330, left: 24, right: 24 });
    expect(margenGlobal(375)).toEqual({ top: 110, bottom: 170, left: 48, right: 60 });
    expect(margenGlobal(1440)).toEqual({ top: 120, bottom: 130, left: 48, right: 60 });
  });
});

describe('límites de cámara', () => {
  it('devuelve la caja suroeste–noreste que contiene todos los puntos', () => {
    expect(limitesDe([[-58.5, -34.8], [-80.3, 25.8], [2.5, 49]])).toEqual([[-80.3, -34.8], [2.5, 49]]);
    expect(limitesDe([[10, 20]])).toEqual([[10, 20], [10, 20]]);
  });

  it('rechaza una lista vacía en lugar de devolver límites inválidos', () => {
    expect(() => limitesDe([])).toThrow(RangeError);
  });
});
