import {
  buildTodayRiskyDishAlert,
  type RiskyDishRow,
} from "@/lib/antiWasteRiskyDishes";

export const TOMORROW_PORTION_CUT_PCT = 15;

export type TomorrowKitchenOrder = {
  tone: "ok" | "watch" | "info";
  kicker: string;
  headline: string;
  action: string;
  dishLabel: string | null;
};

function dishName(labels: string[]): string | null {
  const hit = labels.map((l) => l.trim()).find((l) => l.length > 0);
  return hit ?? null;
}

/**
 * Consigne unique cuisine : demain / ce service, quoi changer sur le plat.
 */
export function buildTomorrowKitchenOrder(input: {
  ranking?: RiskyDishRow[];
  currentMainLabels?: string[];
  currentMenuLabels?: string[];
  gramsPer100Today?: number | null;
  targetGPer100?: number | null;
}): TomorrowKitchenOrder {
  const ranking = input.ranking ?? [];
  const mains = input.currentMainLabels ?? [];
  const menu = input.currentMenuLabels ?? [];
  const dish = dishName(mains) ?? dishName(menu);
  const target =
    input.targetGPer100 != null && input.targetGPer100 > 0
      ? input.targetGPer100
      : null;
  const today = input.gramsPer100Today;
  const alert = buildTodayRiskyDishAlert(ranking, mains, menu, { topN: 5 });
  const top = ranking[0] ?? null;

  const cut = `−${TOMORROW_PORTION_CUT_PCT} % de grammage dès le 1er service, surtout en maternelle, et proposer le RAB.`;

  if (today != null && today > 0 && dish && target != null && today > target) {
    return {
      tone: "watch",
      kicker: "Consigne pour demain",
      headline: `« ${dish} » a trop jeté aujourd’hui`,
      action: cut,
      dishLabel: dish,
    };
  }

  if (alert) {
    return {
      tone: "watch",
      kicker: "Consigne du service",
      headline: `« ${alert.label} » — plat à risque n°${alert.rank}`,
      action: cut,
      dishLabel: alert.label,
    };
  }

  if (today != null && today > 0 && target != null && today > target) {
    return {
      tone: "watch",
      kicker: "Consigne pour demain",
      headline: `Au-dessus de l’objectif (${target} g / 100)`,
      action: cut,
      dishLabel: dish,
    };
  }

  if (top && !dish) {
    return {
      tone: "info",
      kicker: "À retenir",
      headline: `Plat le plus gourmand : « ${top.label} »`,
      action: `S’il revient : ${cut}`,
      dishLabel: top.label,
    };
  }

  if (today != null && today > 0 && (target == null || today <= target)) {
    return {
      tone: "ok",
      kicker: "Consigne pour demain",
      headline: dish
        ? `« ${dish} » : tenir les portions`
        : "Rester sur les portions actuelles",
      action:
        "Même grammage mat. / prim., RAB si besoin, pesée en fin de service.",
      dishLabel: dish,
    };
  }

  return {
    tone: "info",
    kicker: "Consigne du service",
    headline: dish ? `« ${dish} » aujourd’hui` : "Adapter les portions",
    action:
      "Portions plus petites en maternelle, normales en primaire, encourager le RAB, peser en fin de service.",
    dishLabel: dish,
  };
}
