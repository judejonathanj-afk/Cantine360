import { describe, expect, it } from "vitest";
import { buildMayorWasteSnapshot } from "./mayorWasteSnapshot";

describe("buildMayorWasteSnapshot", () => {
  it("calcule kg, euros et écart à l’objectif", () => {
    const snap = buildMayorWasteSnapshot({
      days: 30,
      totalWasteWeightG: 12_500,
      wasteGramsPer100Served: 125,
      targetGPer100: 100,
      servicesWithWaste: 18,
    });
    expect(snap.wasteKg).toBe(12.5);
    expect(snap.euroEstimate).toBe(50);
    expect(snap.vsTargetPct).toBe(25);
    expect(snap.inTarget).toBe(false);
  });

  it("est dans l’objectif sous le plafond", () => {
    const snap = buildMayorWasteSnapshot({
      days: 7,
      totalWasteWeightG: 4000,
      wasteGramsPer100Served: 80,
      targetGPer100: 100,
      servicesWithWaste: 5,
    });
    expect(snap.inTarget).toBe(true);
    expect(snap.vsTargetPct).toBe(-20);
  });
});
