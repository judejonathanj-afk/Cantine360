import type { SchoolLevel } from "@/lib/schoolLevel";

export type WeighLevelNeed = {
  level: SchoolLevel;
  served: number;
  wasteG: number | null;
};

/** Un cycle servi doit avoir une pesée enregistrée (0 g compte). */
export function missingWeighLevels(needs: WeighLevelNeed[]): SchoolLevel[] {
  return needs
    .filter((row) => row.served > 0 && row.wasteG == null)
    .map((row) => row.level);
}

export function isServiceWeighComplete(needs: WeighLevelNeed[]): boolean {
  const servedAny = needs.some((row) => row.served > 0);
  if (!servedAny) return false;
  return missingWeighLevels(needs).length === 0;
}
