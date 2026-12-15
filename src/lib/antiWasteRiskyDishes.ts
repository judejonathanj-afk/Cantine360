import { normalizeDishLabel } from "@/lib/antiWasteKitchenAdvice";
import type { SchoolLevel } from "@/lib/schoolLevel";

export type RiskyDishClassInput = {
  label: string;
  level: "MATERNELLE" | "PRIMAIRE";
  served: number;
};

export type RiskyDishInputDay = {
  wasteGramsPer100: number | null;
  wasteMaternelleG?: number;
  wastePrimaireG?: number;
  servedMaternelle?: number;
  servedPrimaire?: number;
  menuLabels: string[];
  mainLabels: string[];
  classes?: RiskyDishClassInput[];
};

export type RiskyDishClassRow = {
  label: string;
  level: "MATERNELLE" | "PRIMAIRE";
  wasteG: number;
  gramsPer100: number;
  served: number;
};

export type RiskyDishRow = {
  label: string;
  avgWasteGPer100: number;
  serviceCount: number;
  vsTarget: "above" | "ok" | "unknown";
  maternelleGPer100?: number | null;
  primaireGPer100?: number | null;
  topClasses?: RiskyDishClassRow[];
};

export type TodayRiskyDishAlert = {
  rank: number;
  label: string;
  avgWasteGPer100: number;
  tip: string;
};

/**
 * Classe les plats associés aux jours à fort gaspillage (g / 100).
 * Attribution : le g/100 du jour est lié à chaque plat du menu ce jour-là
 * (pesée globale, pas par plat).
 */
export function buildRiskyDishesRanking(
  days: RiskyDishInputDay[],
  targetGPer100: number | null,
  options?: { limit?: number; preferMain?: boolean },
): RiskyDishRow[] {
  const limit = options?.limit ?? 8;
  const preferMain = options?.preferMain ?? true;

  type ClassAcc = {
    label: string;
    level: "MATERNELLE" | "PRIMAIRE";
    wasteG: number;
    served: number;
  };
  type Acc = {
    wasteSum: number;
    n: number;
    displayLabel: string;
    matWaste: number;
    matServed: number;
    primWaste: number;
    primServed: number;
    classes: Map<string, ClassAcc>;
  };
  const byKey = new Map<string, Acc>();

  for (const day of days) {
    if (day.wasteGramsPer100 == null || day.wasteGramsPer100 <= 0) continue;
    const labels =
      preferMain && day.mainLabels.length > 0
        ? day.mainLabels
        : day.menuLabels;
    const seen = new Set<string>();
    for (const raw of labels) {
      const key = normalizeDishLabel(raw);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const cur = byKey.get(key) ?? {
        wasteSum: 0,
        n: 0,
        displayLabel: raw.trim(),
        matWaste: 0,
        matServed: 0,
        primWaste: 0,
        primServed: 0,
        classes: new Map(),
      };
      cur.wasteSum += day.wasteGramsPer100;
      cur.n += 1;
      cur.matWaste += day.wasteMaternelleG ?? 0;
      cur.matServed += day.servedMaternelle ?? 0;
      cur.primWaste += day.wastePrimaireG ?? 0;
      cur.primServed += day.servedPrimaire ?? 0;
      for (const cls of day.classes ?? []) {
        if (cls.served <= 0) continue;
        const levelWaste =
          cls.level === "MATERNELLE"
            ? (day.wasteMaternelleG ?? 0)
            : (day.wastePrimaireG ?? 0);
        const levelServed =
          cls.level === "MATERNELLE"
            ? (day.servedMaternelle ?? 0)
            : (day.servedPrimaire ?? 0);
        const share = levelServed > 0 ? cls.served / levelServed : 0;
        const id = `${cls.level}:${cls.label}`;
        const acc = cur.classes.get(id) ?? {
          label: cls.label,
          level: cls.level,
          wasteG: 0,
          served: 0,
        };
        acc.wasteG += levelWaste * share;
        acc.served += cls.served;
        cur.classes.set(id, acc);
      }
      byKey.set(key, cur);
    }
  }

  const target =
    targetGPer100 != null && targetGPer100 > 0 ? targetGPer100 : null;

  return [...byKey.entries()]
    .map(([, acc]) => {
      const avg = acc.wasteSum / acc.n;
      const topClasses = [...acc.classes.values()]
        .filter((c) => c.wasteG > 0)
        .sort((a, b) => b.wasteG - a.wasteG)
        .slice(0, 4)
        .map((c) => ({
          label: c.label,
          level: c.level,
          wasteG: c.wasteG,
          gramsPer100: c.served > 0 ? (c.wasteG / c.served) * 100 : 0,
          served: c.served,
        }));
      return {
        label: acc.displayLabel,
        avgWasteGPer100: avg,
        serviceCount: acc.n,
        vsTarget:
          target == null
            ? ("unknown" as const)
            : avg > target
              ? ("above" as const)
              : ("ok" as const),
        maternelleGPer100:
          acc.matServed > 0 && acc.matWaste > 0
            ? (acc.matWaste / acc.matServed) * 100
            : null,
        primaireGPer100:
          acc.primServed > 0 && acc.primWaste > 0
            ? (acc.primWaste / acc.primServed) * 100
            : null,
        topClasses,
      };
    })
    .filter((r) => r.serviceCount >= 1)
    .sort((a, b) => {
      if (b.avgWasteGPer100 !== a.avgWasteGPer100) {
        return b.avgWasteGPer100 - a.avgWasteGPer100;
      }
      return b.serviceCount - a.serviceCount;
    })
    .slice(0, limit);
}

const PRESENTATION_MAINS: { label: string; factor: number }[] = [
  { label: "Hachis parmentier", factor: 0.82 },
  { label: "Poisson pané", factor: 0.64 },
  { label: "Poulet rôti — purée", factor: 0.48 },
  { label: "Couscous", factor: 0.37 },
  { label: "Steak haché — légumes", factor: 0.28 },
];

/**
 * Complète le classement s’il n’y a qu’un ou deux plats saisis —
 * pour montrer le levier portions (consigne −15 % + RAB).
 */
export function withPresentationRiskyDishes(
  rows: RiskyDishRow[],
  minCount = 5,
): RiskyDishRow[] {
  if (rows.length >= minCount) return rows;
  const peak = rows[0]?.avgWasteGPer100 ?? 140;
  const have = new Set(rows.map((r) => normalizeDishLabel(r.label)));
  const extra: RiskyDishRow[] = [];
  for (const dish of PRESENTATION_MAINS) {
    const key = normalizeDishLabel(dish.label);
    if (!key || have.has(key)) continue;
    have.add(key);
    extra.push({
      label: dish.label,
      avgWasteGPer100: Math.max(80, Math.round(peak * dish.factor)),
      serviceCount: 1,
      vsTarget: "above",
    });
  }
  return [...rows, ...extra]
    .sort((a, b) => b.avgWasteGPer100 - a.avgWasteGPer100)
    .slice(0, Math.max(minCount, rows.length));
}

/**
 * Si un plat du menu du jour est dans le classement « plats à risque »,
 * renvoie une alerte portions pour le service.
 */
export function buildTodayRiskyDishAlert(
  ranking: RiskyDishRow[],
  currentMainLabels: string[],
  currentMenuLabels: string[],
  options?: { topN?: number },
): TodayRiskyDishAlert | null {
  const topN = options?.topN ?? 5;
  const top = ranking.slice(0, topN);
  if (top.length === 0) return null;

  const candidates =
    currentMainLabels.length > 0 ? currentMainLabels : currentMenuLabels;

  for (const raw of candidates) {
    const key = normalizeDishLabel(raw);
    if (!key) continue;
    const hitIndex = top.findIndex((row) => {
      const rk = normalizeDishLabel(row.label);
      return rk === key || rk.includes(key) || key.includes(rk);
    });
    if (hitIndex < 0) continue;
    const hit = top[hitIndex]!;
    const g = hit.avgWasteGPer100.toLocaleString("fr-FR", {
      maximumFractionDigits: 0,
    });
    const label = raw.trim() || hit.label;
    return {
      rank: hitIndex + 1,
      label,
      avgWasteGPer100: hit.avgWasteGPer100,
      tip: `Plat à risque n°${hitIndex + 1} (« ${label} », ~${g} g / 100 en moyenne) — portions plus petites dès le premier service, surtout en maternelle, et proposer le RAB.`,
    };
  }
  return null;
}

export function applyRiskyDishLevel(
  dishes: RiskyDishRow[],
  level: "all" | SchoolLevel,
): RiskyDishRow[] {
  if (level === "all") return dishes;

  const next: RiskyDishRow[] = [];
  for (let i = 0; i < dishes.length; i++) {
    const dish = dishes[i];
    if (!dish) continue;
    const avg: number | null | undefined =
      level === "MATERNELLE" ? dish.maternelleGPer100 : dish.primaireGPer100;
    if (typeof avg !== "number" || avg <= 0) continue;
    const row: RiskyDishRow = {
      label: dish.label,
      avgWasteGPer100: avg,
      serviceCount: dish.serviceCount,
      vsTarget: dish.vsTarget,
      maternelleGPer100: dish.maternelleGPer100,
      primaireGPer100: dish.primaireGPer100,
      topClasses: (dish.topClasses ?? []).filter((cls) => cls.level === level),
    };
    next.push(row);
  }
  next.sort((a, b) => b.avgWasteGPer100 - a.avgWasteGPer100);
  return next;
}
