import { describe, expect, it } from "vitest";
import { textoCancelacion, textoDemora } from "../../app/shared/utils/metricasTramo";

describe("metricasTramo", () => {
  it("formatea la tasa de cancelación con un decimal y distingue la ausencia de base", () => {
    expect(textoCancelacion(3.25)).toBe("3,3 %");
    expect(textoCancelacion(0)).toBe("0,0 %");
    expect(textoCancelacion(null)).toBe("—");
  });

  it("presenta demoras en minutos, los adelantos aparte y la ausencia de base", () => {
    expect(textoDemora(12.4)).toBe("12 min");
    expect(textoDemora(-5.2)).toBe("5 min antes");
    expect(textoDemora(null)).toBe("—");
  });
});
