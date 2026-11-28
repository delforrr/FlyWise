import { expect, it } from 'vitest';
import { columnasDeArchivo, detectarColumnas } from '~/features/etl-monitoring/utils/columnasCsv';

it('toma los nombres de la cabecera respetando comillas y BOM', () => {
  expect(detectarColumnas('﻿"id","name, full",iata\r\n1,"Ezeiza, BA",EZE\n')).toEqual(['id', 'name, full', 'iata']);
});

it('usa el separador configurado y numera las columnas sin cabecera', () => {
  expect(detectarColumnas('\n1;Ezeiza;EZE\n', ';', false)).toEqual(['0', '1', '2']);
});

it('no detecta columnas en un archivo vacío', () => {
  expect(detectarColumnas('\n\n')).toEqual([]);
});

it('lee solo el comienzo del archivo en el navegador', async () => {
  const archivo = new Blob([`nombre,codigoIso\n${'Argentina,AR\n'.repeat(20000)}`]);
  expect(await columnasDeArchivo(archivo)).toEqual(['nombre', 'codigoIso']);
});
