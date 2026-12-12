import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CodigoAerolineaDto } from './aerolineas/dto/codigo-aerolinea.dto.js';
import { CodigoAeropuertoDto } from './aeropuertos/dto/codigo-aeropuerto.dto.js';
import { NombrePaisDto } from './paises/dto/nombre-pais.dto.js';

const valido = <T extends object>(tipo: new () => T, valor: object) =>
  validateSync(plainToInstance(tipo, valor)).length === 0;

describe('DTO de parámetros públicos del catálogo', () => {
  it('acepta códigos IATA e ICAO de aeropuerto y rechaza el resto', () => {
    for (const codigo of ['EZE', 'saez'])
      expect(valido(CodigoAeropuertoDto, { codigo })).toBe(true);
    for (const codigo of ['EZ', 'SAEZX', "EZ'", ''])
      expect(valido(CodigoAeropuertoDto, { codigo })).toBe(false);
  });

  it('acepta códigos IATA e ICAO de aerolínea y rechaza el resto', () => {
    for (const codigo of ['AR', 'arg'])
      expect(valido(CodigoAerolineaDto, { codigo })).toBe(true);
    for (const codigo of ['A', 'ARGX', 'A;'])
      expect(valido(CodigoAerolineaDto, { codigo })).toBe(false);
  });

  it('acepta nombres de país con tildes y puntuación habitual', () => {
    for (const nombre of ['Argentina', "Côte d'Ivoire", 'Korea, South', 'Perú'])
      expect(valido(NombrePaisDto, { nombre })).toBe(true);
    for (const nombre of ['A', '1Argentina', '<script>', 'x'.repeat(101)])
      expect(valido(NombrePaisDto, { nombre })).toBe(false);
  });
});
