export type CatalogDataset = 'paises' | 'aeropuertos' | 'aerolineas' | 'rutas';

/** OpenFlights solo aporta aerolíneas y rutas; países y aeropuertos vienen de OurAirports. */
export type OpenFlightsDataset = 'aerolineas' | 'rutas';
export const esDatasetOpenFlights = (
  dataset: CatalogDataset,
): dataset is OpenFlightsDataset =>
  dataset === 'aerolineas' || dataset === 'rutas';
