import { describe, expect, it } from "vitest";
import {
  inicioAdministracion,
  navegacionPara,
  puedeAcceder,
} from "../../app/features/auth/permisos";

describe("permisos de administración", () => {
  it("reserva ETL, servicios, indicadores y usuarios a ADMIN", () => {
    for (const path of ["/admin", "/admin/servicios", "/admin/indicadores", "/admin/bts", "/admin/actividad", "/admin/usuarios"]) {
      expect(puedeAcceder("ADMIN", path)).toBe(true);
      expect(puedeAcceder("OPERATOR", path)).toBe(false);
      expect(puedeAcceder(undefined, path)).toBe(false);
    }
    expect(puedeAcceder("OPERATOR", "/admin/vuelos/")).toBe(true);
    expect(puedeAcceder("OPERATOR", "/admin/otra")).toBe(false);
  });

  it("oculta las páginas de proveedores y elige el inicio de cada rol", () => {
    expect(navegacionPara("ADMIN").map((s) => s.to)).not.toContain("/admin/bts");
    expect(navegacionPara(undefined)).toEqual([]);
    expect(inicioAdministracion("ADMIN")).toBe("/admin");
    expect(inicioAdministracion("OPERATOR")).toBe("/admin/aeropuertos");
    expect(inicioAdministracion(undefined)).toBeNull();
  });
});
