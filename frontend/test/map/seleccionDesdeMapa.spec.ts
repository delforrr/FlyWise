import { describe, expect, it } from 'vitest';
import { margenAdaptativo, margenGlobal } from '../../app/features/mapa-vuelos/utils/camaraMapa';
import { cambioPorClic, objetoDelMapa } from '../../app/features/mapa-vuelos/utils/seleccionDesdeMapa';
import type { Aeropuerto } from '../../app/types/airport';
import type { FlightRoute } from '../../app/types/route';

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
