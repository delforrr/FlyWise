import { ServiceUnavailableException } from '@nestjs/common';
import type { LugarBuscado } from './adaptador/wikivoyage.js';
import type { DestinosRepository } from './destinos.repository.js';
import type { FuentesTurismo } from './fuentes-turismo.js';
import { ItinerarioService } from './itinerario.service.js';

const aeropuerto = {
  coincidencias: 1,
  id: 'eze',
  iata: 'EZE',
  nombre: 'Ezeiza',
  ciudad: 'Buenos Aires',
  latitud: -34.8,
  longitud: -58.5,
  pais: 'Argentina',
  codigoIsoPais: 'AR',
  pedido: true,
};

function crear(guia: (lugar: LugarBuscado) => Promise<unknown>) {
  const repository = {
    aeropuertosDeCiudad: () => Promise.resolve([aeropuerto]),
    matrizDistanciasKm: (puntos: unknown[]) =>
      Promise.resolve(puntos.map(() => puntos.map(() => 1))),
  };
  const fuentes = {
    ciudadWikidata: () => Promise.reject(new Error('Wikidata caído')),
    guia,
    popularidadEntidades: () => Promise.resolve({}),
    imagenesEntidades: () => Promise.resolve({}),
    galeria: () => Promise.resolve({}),
  };
  return new ItinerarioService(
    repository as unknown as DestinosRepository,
    fuentes as unknown as FuentesTurismo,
  );
}

describe('ItinerarioService', () => {
  it('sin artículo en la guía devuelve un itinerario vacío, sin Wikidata no falla', async () => {
    const resultado = await crear(() => Promise.resolve(null)).itinerario(
      'eze',
      3,
    );
    expect(resultado).toEqual({
      ciudad: 'Buenos Aires',
      dias: 3,
      guia: null,
      itinerario: [],
    });
  });

  it('si la guía no responde contesta 503 en lugar de un itinerario vacío', async () => {
    await expect(
      crear(() => Promise.reject(new Error('429'))).itinerario('EZE', 2),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('si la guía en español no ubica sus atracciones usa la inglesa', async () => {
    const guia = (idioma: 'es' | 'en', lat: number | null) => ({
      idioma,
      titulo: `Guía ${idioma}`,
      url: `https://${idioma}.wikivoyage.org/wiki/X`,
      licencia: 'CC BY-SA 4.0',
      secciones: [
        {
          clave: 'ver',
          listados: [
            { nombre: 'Obelisco', descripcion: null, url: null, lat, lon: lat },
          ],
        },
      ],
    });
    const pedidas: LugarBuscado[] = [];
    const resultado = await crear((lugar) => {
      pedidas.push(lugar);
      return Promise.resolve(
        lugar.articulos?.es === null ? guia('en', -34.6) : guia('es', null),
      );
    }).itinerario('EZE', 1);
    expect(pedidas).toHaveLength(2);
    expect(resultado.guia).toMatchObject({ idioma: 'en', titulo: 'Guía en' });
    expect(resultado.itinerario[0].paradas.map((p) => p.nombre)).toEqual([
      'Obelisco',
    ]);
  });
});
