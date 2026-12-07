import { describe, expect, it } from "vitest";
import {
  gruposPara,
  inicioAdministracion,
  navegacionPara,
  puedeAcceder,
} from "../../app/features/auth/utils/permisos";

describe("permisos de administración", () => {
  it("reserva ETL, servicios, indicadores y usuarios a ADMIN", () => {
    for (const path of ["/admin", "/admin/sistema", "/admin/servicios", "/admin/indicadores", "/admin/usuarios"]) {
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

it("agrupa el menú por tema y omite los grupos sin acceso", () => {
  expect(gruposPara("ADMIN").map((g) => g.grupo)).toEqual(["Cargas", "Datos", "Administración"]);
  expect(gruposPara("OPERATOR").map((g) => g.grupo)).toEqual(["Datos"]);
});
