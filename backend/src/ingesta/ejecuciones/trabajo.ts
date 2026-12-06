/** Lee el id de ejecución del `data` de un trabajo: Redis no garantiza su forma. */
export function ejecucionIdDe(data: unknown, campo = 'ejecucionId') {
  const id =
    data && typeof data === 'object'
      ? (data as Record<string, unknown>)[campo]
      : undefined;
  if (typeof id !== 'string' || !id)
    throw new Error('El trabajo no indica su ejecución');
  return id;
}
