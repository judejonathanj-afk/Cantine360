import { FOOD_WASTE_EUR_PER_KG } from "@/lib/defaultAntiWaste";

export type MayorWasteSnapshot = {
  days: 7 | 30;
  wasteKg: number;
  euroEstimate: number;
  gramsPer100: number | null;
  targetGPer100: number;
  vsTargetPct: number | null;
  inTarget: boolean | null;
  servicesWithWaste: number;
  euroPerKg: number;
};

export function buildMayorWasteSnapshot(opts: {
  days: 7 | 30;
  totalWasteWeightG: number;
  wasteGramsPer100Served: number | null;
  targetGPer100: number;
  servicesWithWaste: number;
  euroPerKg?: number;
}): MayorWasteSnapshot {
  const euroPerKg = opts.euroPerKg ?? FOOD_WASTE_EUR_PER_KG;
  const wasteKg = Math.round((opts.totalWasteWeightG / 1000) * 100) / 100;
  const g = opts.wasteGramsPer100Served;
  const target = opts.targetGPer100;
  const vsTargetPct =
    g != null && g > 0 && target > 0
      ? Math.round(((g - target) / target) * 1000) / 10
      : null;
  return {
    days: opts.days,
    wasteKg,
    euroEstimate: Math.round(wasteKg * euroPerKg * 10) / 10,
    gramsPer100: g,
    targetGPer100: target,
    vsTargetPct,
    inTarget: vsTargetPct == null ? null : vsTargetPct <= 0,
    servicesWithWaste: opts.servicesWithWaste,
    euroPerKg,
  };
}
