import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrecioMes } from './adaptador/travelpayouts.js';
import type { DestinosRepository } from './destinos.repository.js';
import type { FuentesTurismo } from './fuentes-turismo.js';
import { PreciosService } from './precios.service.js';

const aeropuerto = (iata: string) => ({
  coincidencias: 1,
  id: iata.toLowerCase(),
  iata,
  nombre: iata,
  ciudad: 'Madrid',
  latitud: 40.4,
  longitud: -3.6,
  pais: 'España',
  codigoIsoPais: 'ES',
  pedido: iata === 'MAD',
});
const precio = (
  mes: string,
  valor: number,
  aerolinea: string | null,
): PrecioMes => ({
  mes,
  precio: valor,
  aerolinea,
  numeroVuelo: '1',
  escalas: 0,
  salida: null,
  regreso: null,
});

function crear(
  token: string | undefined,
  precios: () => Promise<PrecioMes[]> = () =>
    Promise.resolve([
      precio('2027-02', 829, 'LA'),
      precio('2027-03', 900, 'ZZ'),
    ]),
) {
  const pedidos: unknown[][] = [];
  const servicio = new PreciosService(
    {
      aeropuertosDeCiudad: () =>
        Promise.resolve([aeropuerto('MAD'), aeropuerto('TOJ')]),
      aeropuertoPorIata: (iata: string) =>
        Promise.resolve({
          id: `id-${iata}`,
          iata,
          nombre: `Aeropuerto ${iata}`,
          ciudad: null,
        }),
      nombresAerolineas: () =>
        Promise.resolve(new Map([['LA', 'LATAM Airlines']])),
    } as unknown as DestinosRepository,
    {
      preciosMensuales: (...args: unknown[]) => {
        pedidos.push(args);
        return precios();
      },
    } as unknown as FuentesTurismo,
    { get: () => token } as unknown as ConfigService,
  );
  return { servicio, pedidos };
}

describe('PreciosService', () => {
  it('cotiza desde EZE por defecto y suma el nombre de la aerolínea del catálogo', async () => {
    const { servicio, pedidos } = crear('token');
    const respuesta = await servicio.precios('mad');
    expect(pedidos).toEqual([['EZE', 'MAD', 'token']]);
    expect(respuesta).toMatchObject({
      origen: 'EZE',
      origenAeropuerto: { id: 'id-EZE', iata: 'EZE' },
      destino: 'MAD',
      moneda: 'USD',
      configurado: true,
    });
    expect(respuesta.precios.map((p) => [p.precio, p.nombreAerolinea])).toEqual(
      [
        [829, 'LATAM Airlines'],
        [900, null],
      ],
    );
  });

  it('sin token o dentro de la misma ciudad no consulta la fuente', async () => {
    const sinToken = crear(undefined);
    expect(await sinToken.servicio.precios('MAD', 'MIA')).toMatchObject({
      configurado: false,
      precios: [],
    });
    const mismaCiudad = crear('token');
    expect(await mismaCiudad.servicio.precios('MAD', 'toj')).toMatchObject({
      configurado: true,
      precios: [],
    });
    expect([...sinToken.pedidos, ...mismaCiudad.pedidos]).toEqual([]);
  });

  it('si la fuente falla responde 503', async () => {
    const { servicio } = crear('token', () => Promise.reject(new Error('401')));
    await expect(servicio.precios('MAD')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
