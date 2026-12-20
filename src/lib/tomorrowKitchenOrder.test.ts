import { describe, expect, it } from "vitest";
import { buildTomorrowKitchenOrder } from "./tomorrowKitchenOrder";

describe("buildTomorrowKitchenOrder", () => {
  it("ordonne −15 % si le plat du jour a trop jeté", () => {
    const order = buildTomorrowKitchenOrder({
      currentMainLabels: ["Lasagnes"],
      gramsPer100Today: 140,
      targetGPer100: 100,
    });
    expect(order.tone).toBe("watch");
    expect(order.headline.toLowerCase()).toContain("lasagne");
    expect(order.action).toContain("15");
  });

  it("ordonne une consigne du service si le plat est dans le classement", () => {
    const order = buildTomorrowKitchenOrder({
      ranking: [
        {
          label: "Poisson pané",
          avgWasteGPer100: 180,
          serviceCount: 4,
          vsTarget: "above",
        },
      ],
      currentMainLabels: ["Poisson pané"],
      targetGPer100: 100,
    });
    expect(order.kicker.toLowerCase()).toContain("service");
    expect(order.action).toContain("15");
  });

  it("après pesée sans g / 100, consigne demain (pas aujourd’hui)", () => {
    const order = buildTomorrowKitchenOrder({
      currentMainLabels: ["lasagne"],
    });
    expect(order.headline.toLowerCase()).toContain("demain");
    expect(order.headline.toLowerCase()).not.toContain("aujourd");
    expect(order.action).toContain("15");
  });

  it("tient les portions sous l’objectif", () => {
    const order = buildTomorrowKitchenOrder({
      currentMainLabels: ["Poulet"],
      gramsPer100Today: 70,
      targetGPer100: 100,
    });
    expect(order.tone).toBe("ok");
    expect(order.action.toLowerCase()).toContain("pesée");
  });
});
