import { ref } from 'vue';
import { useFlightSelection } from './useFlightSelection';

/** Invierte origen y destino; `giro` suma media vuelta por cambio para animar el ícono del botón. */
export function useIntercambioAeropuertos() {
  const { swapAirports } = useFlightSelection();
  const giro = ref(0);
  function intercambiar() {
    swapAirports();
    giro.value += 180;
  }
  return { giro, intercambiar };
}
