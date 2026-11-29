import { describe, expect, it } from "vitest";
import {
  isServiceWeighComplete,
  missingWeighLevels,
} from "./serviceWeighComplete";

describe("serviceWeighComplete", () => {
  it("bloque s’il y a des assiettes sans pesée", () => {
    expect(
      isServiceWeighComplete([
        { level: "MATERNELLE", served: 12, wasteG: null },
        { level: "PRIMAIRE", served: 20, wasteG: 800 },
      ]),
    ).toBe(false);
    expect(
      missingWeighLevels([
        { level: "MATERNELLE", served: 12, wasteG: null },
        { level: "PRIMAIRE", served: 20, wasteG: 800 },
      ]),
    ).toEqual(["MATERNELLE"]);
  });

  it("accepte 0 g comme pesée faite", () => {
    expect(
      isServiceWeighComplete([
        { level: "MATERNELLE", served: 10, wasteG: 0 },
        { level: "PRIMAIRE", served: 0, wasteG: null },
      ]),
    ).toBe(true);
  });

  it("refuse un service sans assiette servie", () => {
    expect(
      isServiceWeighComplete([
        { level: "MATERNELLE", served: 0, wasteG: 100 },
        { level: "PRIMAIRE", served: 0, wasteG: 100 },
      ]),
    ).toBe(false);
  });
});
