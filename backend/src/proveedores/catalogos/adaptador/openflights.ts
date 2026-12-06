import { FilaInvalida, OPENFLIGHTS_COLUMNS } from './catalogo.js';
import type { OpenFlightsDataset } from '../../../catalogo/dominio/dataset.js';

// OpenFlights has no header: field order is part of its published contract.
export function readOpenFlightsRow(
  dataset: OpenFlightsDataset,
  row: Record<string, string>,
): Record<string, unknown> {
  const columns = OPENFLIGHTS_COLUMNS[dataset];
  if (Object.keys(row).length !== columns.length)
    throw new FilaInvalida('columns: cantidad incorrecta');
  return Object.fromEntries(
    columns.map((field, index) => [field, row[String(index)]]),
  );
}
