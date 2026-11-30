export function filterMetricsByLevel<
  T extends { group?: { level?: string | null } },
>(
  metrics: T[],
  levelFilter: "all" | "MATERNELLE" | "PRIMAIRE",
): T[] {
  if (levelFilter === "all") return metrics;
  return metrics.filter((m) => (m.group?.level ?? "PRIMAIRE") === levelFilter);
}
