import type { CiudadIndice, Imagen } from '../types/turismo';

/**
 * Lo que la tarjeta del índice ya sabe de la ciudad, para que la ficha muestre la foto y
 * el nombre mientras llega su respuesta. Sin esto, la transición de vista entre la tarjeta
 * y la portada no tendría con qué empalmar.
 */
export interface PreviaDestino {
  iata: string;
  nombre: string;
  pais: string;
  codigoIsoPais: string | null;
  foto: Imagen | null;
}

export function usePreviaDestino() {
  const previa = useState<PreviaDestino | null>('turismo-previa', () => null);

  function recordar(ciudad: CiudadIndice) {
    previa.value = {
      iata: ciudad.iata,
      nombre: ciudad.nombreEs ?? ciudad.ciudad,
      pais: ciudad.pais,
      codigoIsoPais: ciudad.codigoIsoPais,
      foto: ciudad.foto,
    };
  }

  /** La previa de `iata`, o null si se llegó a la ficha por otro camino. */
  const de = (iata: string) => (previa.value?.iata === iata ? previa.value : null);

  return { recordar, de };
}
