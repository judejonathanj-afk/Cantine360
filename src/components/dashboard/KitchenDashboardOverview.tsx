"use client";

import { useMemo, useState } from "react";
import { BarChart3, CalendarDays, Flame, Recycle, Scale, Trash2, X } from "lucide-react";
import { AvisDuSuiviCard } from "@/components/dashboard/AvisDuSuiviCard";
import { ServedWasteEvolutionChart } from "@/components/dashboard/ServedWasteEvolutionChart";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DashboardDayDetailRow } from "@/lib/buildDashboardDayDetailRows";
import type { CantineServiceRow, CantineWasteDayRow } from "@/lib/cantinePulse";
import {
  applyRiskyDishLevel,
  withPresentationRiskyDishes,
  type RiskyDishRow,
} from "@/lib/antiWasteRiskyDishes";
import { schoolLevelLabelFr, type SchoolLevel } from "@/lib/schoolLevel";
import { cn } from "@/lib/utils";
import type { LevelFilterValue } from "@/lib/scopedLevelFilter";

function LevelBadge({ level }: { level: LevelFilterValue }) {
  const isMaternelle = level === "MATERNELLE";
  const isPrimaire = level === "PRIMAIRE";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-semibold",
        isMaternelle && "bg-[#d7eef8] text-[#0b4a66]",
        isPrimaire && "bg-[#d8f5e5] text-[#0d3b2e]",
        !isMaternelle && !isPrimaire && "bg-zinc-100 text-zinc-600",
      )}
    >
      {level === "all" ? "Tous niveaux" : schoolLevelLabelFr(level as SchoolLevel)}
    </span>
  );
}

function formatDayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

function formatChartDayLabel(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "numeric",
  }).format(d);
}

export function KitchenDashboardOverview({
  days,
  levelFilter,
  perDayRows,
  wasteGramsPer100,
  targetGPer100,
  pulseRows = [],
  pulseWasteRows = [],
  riskyDishes = [],
  showRiskyDishes = false,
}: {
  days: 7 | 30;
  levelFilter: LevelFilterValue;
  perDayRows: DashboardDayDetailRow[];
  wasteGramsPer100: number | null;
  targetGPer100: number | null;
  pulseRows?: CantineServiceRow[];
  pulseWasteRows?: CantineWasteDayRow[];
  riskyDishes?: RiskyDishRow[];
  showRiskyDishes?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const series = useMemo(
    () =>
      perDayRows.map((row) => ({
        label: formatChartDayLabel(row.date),
        served: row.served,
        wasteWeightG: row.wasteWeightG,
        gramsPer100Waste: row.wasteGramsPer100,
      })),
    [perDayRows],
  );
  const hasData = series.some((row) => row.served > 0 || row.wasteWeightG > 0);
  const visibleRiskyDishes = useMemo(
    () =>
      withPresentationRiskyDishes(
        applyRiskyDishLevel(riskyDishes, levelFilter),
      ),
    [riskyDishes, levelFilter],
  );
  const totals = useMemo(() => {
    return perDayRows.reduce(
      (acc, row) => {
        acc.wasteG += row.wasteWeightG;
        acc.rab += row.rab;
        acc.refused += row.refused;
        if (row.wasteWeightG > acc.peakWaste) {
          acc.peakWaste = row.wasteWeightG;
          acc.peakDate = row.date;
        }
        return acc;
      },
      { wasteG: 0, rab: 0, refused: 0, peakWaste: 0, peakDate: "" },
    );
  }, [perDayRows]);

  const previewDishes = visibleRiskyDishes.slice(0, 5);

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          showRiskyDishes
            ? "Plats à risque"
            : "Évolution des assiettes servies et des déchets"
        }
        className={cn(
          "flex h-full min-h-[22rem] flex-col rounded-[28px] bg-white p-5 text-left shadow-[0_12px_28px_-18px_rgba(24,24,27,0.22)] ring-1 ring-zinc-100 transition-transform duration-200 ease-out hover:z-10 hover:scale-[1.03] hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:scale-100 sm:p-6",
          showRiskyDishes && "sm:p-7",
        )}
      >
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-3",
            showRiskyDishes ? "mb-5" : "mb-3",
          )}
        >
          <div className="min-w-0 flex-1">
            <h2
              className={cn(
                "flex items-center gap-2.5 font-display font-extrabold tracking-tight text-zinc-950",
                showRiskyDishes
                  ? "text-2xl sm:text-3xl"
                  : "text-lg sm:text-xl",
              )}
            >
              {showRiskyDishes ? (
                <Flame
                  className="size-8 shrink-0 text-[#6d28d9] sm:size-9"
                  strokeWidth={2.25}
                  aria-hidden
                />
              ) : (
                <BarChart3
                  className="mt-0.5 size-6 shrink-0 text-[#5b21b6]"
                  strokeWidth={2.25}
                  aria-hidden
                />
              )}
              {showRiskyDishes
                ? "Plats à risque"
                : "Évolution des assiettes servies et des déchets"}
            </h2>
            <p
              className={cn(
                "mt-1.5 font-medium text-zinc-400",
                showRiskyDishes ? "text-base sm:text-lg" : "text-sm",
              )}
            >
              {showRiskyDishes
                ? `Classés du plus gourmand au plus léger — ${days} jours`
                : `Portions servies, poids des déchets et g / 100 assiettes — ${days} jours`}
            </p>
          </div>
          <LevelBadge level={levelFilter} />
        </div>
        {showRiskyDishes ? (
          previewDishes.length === 0 ? (
            <p className="flex flex-1 items-center py-10 text-base font-medium text-zinc-500 sm:text-lg">
              Pas encore de classement. Dès que les menus et les pesées sont
              saisis, les plats les plus gourmands apparaîtront ici.
            </p>
          ) : (
            <ul className="flex min-h-0 flex-1 flex-col gap-1.5">
              {previewDishes.map((dish, i) => (
                <li
                  key={`${dish.label}-${i}`}
                  className="flex items-center gap-2.5 rounded-xl bg-[#f5f3ff] px-3 py-2"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#6d28d9] text-[11px] font-extrabold text-white">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-bold capitalize leading-snug text-zinc-950">
                    {dish.label}
                  </span>
                  <span className="shrink-0 text-sm font-extrabold tabular-nums text-[#5b21b6]">
                    {Math.round(dish.avgWasteGPer100).toLocaleString("fr-FR")}{" "}
                    g / 100
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : !hasData ? (
          <p className="py-10 text-sm font-medium text-zinc-500">
            Pas encore de données sur la période pour tracer le graphique.
          </p>
        ) : (
          <ServedWasteEvolutionChart series={series} className="h-[220px] min-h-[220px]" />
        )}
      </button>

      <AvisDuSuiviCard
        days={days}
        perDayRows={perDayRows}
        wasteGramsPer100={wasteGramsPer100}
        targetGPer100={targetGPer100}
        pulseRows={pulseRows}
        pulseWasteRows={pulseWasteRows}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          overlayClassName="z-[100]"
          className={cn(
            "z-[100] gap-0 overflow-hidden rounded-3xl border-0 p-0 shadow-[0_24px_60px_-24px_rgba(15,60,40,0.45)]",
            showRiskyDishes
              ? "!flex max-h-[min(88vh,44rem)] max-w-4xl flex-col sm:max-w-4xl"
              : "max-w-3xl sm:max-w-3xl",
          )}
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute right-4 top-4 z-30 flex size-8 items-center justify-center rounded-full bg-white text-zinc-500 shadow-sm ring-1 ring-zinc-200 transition hover:bg-zinc-50 hover:text-zinc-800"
            aria-label="Fermer"
          >
            <X className="size-4" />
          </button>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="relative shrink-0 px-5 pb-2 pt-5 sm:px-7">
              <div className="relative flex items-start gap-3 pr-10">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#ece7fa] text-[#5b21b6] shadow-sm sm:size-14">
                  {showRiskyDishes ? (
                    <Flame className="size-7" strokeWidth={2.4} aria-hidden />
                  ) : (
                    <BarChart3 className="size-6" strokeWidth={2.4} aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <DialogTitle
                    className={cn(
                      "font-extrabold leading-none tracking-tight text-zinc-950",
                      showRiskyDishes
                        ? "text-2xl sm:text-3xl"
                        : "text-[1.75rem]",
                    )}
                  >
                    {showRiskyDishes
                      ? "Plats à risque"
                      : "Évolution des assiettes servies et des déchets"}
                  </DialogTitle>
                  <DialogDescription
                    className={cn(
                      "mt-1.5 font-semibold text-zinc-800",
                      showRiskyDishes ? "text-sm sm:text-base" : "text-sm sm:text-base",
                    )}
                  >
                    {showRiskyDishes
                      ? `Les plats qui jettent le plus — ${days} jours. C’est ce classement qui déclenche la consigne : −15 % de grammage dès le 1er service, surtout en maternelle, et proposer le RAB.`
                      : `Portions servies, poids des déchets et g / 100 assiettes — ${days} jours.`}
                  </DialogDescription>
                  <div className="mt-2">
                    <LevelBadge level={levelFilter} />
                  </div>
                </div>
              </div>
            </div>

            <div
              className={cn(
                "space-y-3 px-5 pb-6 pt-3 sm:px-7",
                showRiskyDishes &&
                  "h-[min(58vh,26rem)] min-h-0 flex-1 overflow-y-scroll pr-2 [scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-2.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-400 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-zinc-100",
              )}
            >
              {showRiskyDishes ? (
                visibleRiskyDishes.length === 0 ? (
                  <p className="py-10 text-center text-base font-medium text-zinc-500 sm:text-lg">
                    Pas encore de classement. Dès que les menus et les pesées
                    sont saisis, les plats les plus gourmands apparaîtront ici.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {visibleRiskyDishes.map((dish, i) => (
                      <li
                        key={`${dish.label}-${i}`}
                        className="rounded-xl bg-[#f5f3ff] px-3 py-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[#6d28d9] text-[11px] font-extrabold text-white">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-extrabold capitalize leading-snug text-zinc-950 sm:text-base">
                              {dish.label}
                            </p>
                            <p className="mt-0.5 text-xs font-medium text-zinc-500">
                              {dish.serviceCount === 1
                                ? "Vu sur 1 service"
                                : `Vu sur ${dish.serviceCount} services`}
                              {dish.vsTarget === "above"
                                ? " · au-dessus de l’objectif"
                                : dish.vsTarget === "ok"
                                  ? " · dans l’objectif"
                                  : ""}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold text-zinc-600">
                              {dish.maternelleGPer100 != null ? (
                                <span className="rounded-full bg-white px-2 py-0.5">
                                  Mat. {Math.round(dish.maternelleGPer100)} g / 100
                                </span>
                              ) : null}
                              {dish.primaireGPer100 != null ? (
                                <span className="rounded-full bg-white px-2 py-0.5">
                                  Prim. {Math.round(dish.primaireGPer100)} g / 100
                                </span>
                              ) : null}
                              {dish.vsTarget === "above" ? (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900">
                                  Consigne : −15 % de grammage, RAB
                                </span>
                              ) : null}
                            </div>
                            {(dish.topClasses ?? []).length > 0 ? (
                              <p className="mt-1 text-[11px] font-medium leading-snug text-zinc-500">
                                Classes :{" "}
                                {(dish.topClasses ?? [])
                                  .slice(0, 4)
                                  .map((cls) => cls.label)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </div>
                          <p className="shrink-0 text-right font-display text-lg font-extrabold tabular-nums text-[#5b21b6]">
                            {Math.round(dish.avgWasteGPer100).toLocaleString("fr-FR")}
                            <span className="ml-0.5 text-xs font-bold">g / 100</span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
              {showRiskyDishes ? null : (
              <>
              <div className="rounded-[1.5rem] bg-white px-2 py-2 sm:px-3">
                {!hasData ? (
                  <p className="py-8 text-center text-sm font-medium text-zinc-500">
                    Pas encore de données sur la période pour tracer le graphique.
                  </p>
                ) : (
                  <ServedWasteEvolutionChart
                    series={series}
                    className="h-[280px] min-h-[280px]"
                  />
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-3">
                <div className="flex items-center gap-3 rounded-[1.25rem] bg-[#e7f8ef] px-4 py-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0f9f4f] shadow-sm">
                    <Trash2 className="size-5" strokeWidth={2.2} aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#047857]">
                      Déchets
                    </p>
                    <p className="font-display text-xl font-extrabold leading-none tabular-nums text-zinc-950">
                      {(totals.wasteG / 1000).toLocaleString("fr-FR", {
                        maximumFractionDigits: 1,
                      })}{" "}
                      kg
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-[1.25rem] bg-[#e7f8ef] px-4 py-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0f9f4f] shadow-sm">
                    <Scale className="size-5" strokeWidth={2.2} aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#047857]">
                      RAB
                    </p>
                    <p className="font-display text-xl font-extrabold leading-none tabular-nums text-zinc-950">
                      {totals.rab.toLocaleString("fr-FR")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-[1.25rem] bg-[#e7f8ef] px-4 py-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0f9f4f] shadow-sm">
                    <Recycle className="size-5" strokeWidth={2.2} aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wide text-[#047857]">
                      Refus
                    </p>
                    <p className="font-display text-xl font-extrabold leading-none tabular-nums text-zinc-950">
                      {totals.refused.toLocaleString("fr-FR")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-[1.25rem] bg-[#e7f8ef] px-4 py-3.5">
                  <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#047857]">
                    <CalendarDays className="size-4" aria-hidden />
                    Jour le plus lourd
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-zinc-950">
                    {totals.peakWaste > 0
                      ? `${formatDayLabel(totals.peakDate)} · ${(totals.peakWaste / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} kg`
                      : "Pas encore de jour de pointe"}
                  </p>
                </div>
                <div className="rounded-[1.25rem] bg-[#e7f8ef] px-4 py-3.5">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[#047857]">
                    Soit
                  </p>
                  <p className="mt-1 font-display text-xl font-extrabold tabular-nums text-zinc-950">
                    {wasteGramsPer100 != null
                      ? `${Math.round(wasteGramsPer100).toLocaleString("fr-FR")} g / 100`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-zinc-700">
                    de déchets pour 100 assiettes servies
                  </p>
                </div>
              </div>
              </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

