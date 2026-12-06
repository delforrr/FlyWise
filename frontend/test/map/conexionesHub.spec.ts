import { describe, expect, it } from "vitest";
import {
  coincideBusquedaConexion,
  destinoConectado,
  enFiltroConexion,
  ordenarConexiones,
} from "../../app/features/map/utils/conexionesHub";
import { puntualidadFixture, SEED_ROUTES } from "../fixtures/routes";

const [ezeMad] = SEED_ROUTES;
const ruta = (id: string, distanciaKm: number, otp15: number | null, ciudad: string) => ({
  ...ezeMad!, id, distanciaKm, destino: { ...ezeMad!.destino, ciudad }, puntualidad: puntualidadFixture(otp15, otp15 === null ? "SIN_DATOS" : otp15 > 85 ? "ALTA" : "BAJA"),
});

describe("conexionesHub", () => {
  it("devuelve el extremo opuesto al hub elegido", () => {
    expect(destinoConectado(ezeMad!, "EZE")).toMatchObject({ id: "MAD", iata: "MAD", ciudad: "Madrid", hubIata: "EZE" });
    expect(destinoConectado(ezeMad!, "MAD")).toMatchObject({ id: "EZE", iata: "EZE", ciudad: "Buenos Aires", hubIata: "MAD" });
  });

  it("filtra por los niveles que clasificó el backend", () => {
    const alta = ruta("a", 1, 90, "A");
    const baja = ruta("b", 1, 40, "B");
    expect([alta, baja].filter(r => enFiltroConexion(r, "high")).map(r => r.id)).toEqual(["a"]);
    expect([alta, baja].filter(r => enFiltroConexion(r, "delayed")).map(r => r.id)).toEqual(["b"]);
    expect([alta, baja].filter(r => enFiltroConexion(r, "all"))).toHaveLength(2);
  });

  it("busca por destino conectado o aerolínea sin distinguir mayúsculas", () => {
    expect(coincideBusquedaConexion(ezeMad!, "  madr ", "EZE")).toBe(true);
    expect(coincideBusquedaConexion(ezeMad!, "iberia", "EZE")).toBe(true);
    expect(coincideBusquedaConexion(ezeMad!, "madrid", "MAD")).toBe(false);
    expect(coincideBusquedaConexion(ezeMad!, "", "EZE")).toBe(true);
  });

  it("ordena sin mutar la lista y deja sin OTP al final", () => {
    const rutas = [ruta("a", 300, null, "Cusco"), ruta("b", 100, 70, "Asunción"), ruta("c", 200, 95, "Bogotá")];
    expect(ordenarConexiones(rutas, "otp-desc", "EZE").map(r => r.id)).toEqual(["c", "b", "a"]);
    expect(ordenarConexiones(rutas, "dist-asc", "EZE").map(r => r.id)).toEqual(["b", "c", "a"]);
    expect(ordenarConexiones(rutas, "dist-desc", "EZE").map(r => r.id)).toEqual(["a", "c", "b"]);
    expect(ordenarConexiones(rutas, "ciudad-asc", "EZE").map(r => r.id)).toEqual(["b", "c", "a"]);
    expect(rutas.map(r => r.id)).toEqual(["a", "b", "c"]);
  });

  it("ordena por menor cancelación o menor demora y deja sin dato al final", () => {
    const con = (id: string, tasaCancelacion: number | null, demoraPromedioMin: number | null) => {
      const base = ruta(id, 1, 80, id);
      return { ...base, puntualidad: { ...base.puntualidad, resultado: { ...base.puntualidad.resultado, tasaCancelacion, demoraPromedioMin } } };
    };
    const rutas = [con("a", null, null), con("b", 5, 30), con("c", 1, -4), con("d", 3, 12)];
    expect(ordenarConexiones(rutas, "cancel-asc", "EZE").map(r => r.id)).toEqual(["c", "d", "b", "a"]);
    expect(ordenarConexiones(rutas, "demora-asc", "EZE").map(r => r.id)).toEqual(["c", "d", "b", "a"]);
  });
});
