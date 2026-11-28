import { describe, expect, it } from "vitest";
import { camposDe, ErrorSolicitud, erroresDeCampo } from "../../app/shared/utils/erroresCampo";

describe("errores por campo del backend", () => {
  it("traduce `errores` del ValidationPipe a errores de UForm, con alias", () => {
    const causa = { data: { errores: { nombre: ["No puede quedar vacío."], activa: ["Debe ser verdadero o falso.", "Otro."] } } };
    expect(erroresDeCampo(causa, { activa: "actividad" })).toEqual([
      { name: "nombre", message: "No puede quedar vacío." },
      { name: "actividad", message: "Debe ser verdadero o falso. Otro." },
    ]);
  });

  it("ignora respuestas sin errores por campo", () => {
    expect(erroresDeCampo({ data: { message: "Conflicto" } })).toEqual([]);
    expect(erroresDeCampo(null)).toEqual([]);
    expect(camposDe(new Error("x"))).toEqual([]);
    const error = new ErrorSolicitud("Revisá", [{ name: "iata", message: "El formato no es válido." }]);
    expect(camposDe(error)).toEqual([{ name: "iata", message: "El formato no es válido." }]);
  });
});
