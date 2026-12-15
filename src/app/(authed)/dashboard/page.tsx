import { db } from "@/server/db";
import { Prisma } from "@/generated/prisma/client";
import {
  getEstablishmentSessionForRole,
  getServerSession,
  type EstablishmentRole,
  type EstablishmentSession,
} from "@/server/auth";
import { redirect } from "next/navigation";
import { redirectToEstablishmentLogin } from "@/lib/loginRedirect";
import DashboardPanels, { type DashboardEcoGroupRow } from "./DashboardPanels";
import {
  servicesToCantinePulseRows,
  servicesToCantinePulseWasteRows,
  type ServiceWithGroupMetrics,
} from "@/lib/cantinePulseRows";
import type { CantineServiceRow, CantineWasteDayRow } from "@/lib/cantinePulse";
import { EcoObjectivePeriod, MealType } from "@/generated/prisma/client";
import { sumServiceMetrics, sumServiceMetricsForGroup } from "@/lib/commissionBilan";
import {
  ecoObjectiveBounds,
  ecoPeriodTitleFr,
  ecoPriorPhraseFr,
  ecoRestesParenFr,
} from "@/lib/ecoObjectivePeriod";
import { getEstablishmentEcoSettings } from "@/server/establishmentEco";
import { getEstablishmentAntiWasteSettings } from "@/server/establishmentAntiWaste";
import { getGroupsForAdmin } from "@/server/groupsForAdmin";
import { getSchoolsForAdmin } from "@/server/schoolsForAdmin";
import { formatGroupLabel } from "@/lib/groupLabel";
import { formatServiceDateKey } from "@/lib/serviceDate";
import { aggregateTotalsByLevel } from "@/lib/buildLevelComparisonSeries";
import { wasteWeightForLevel } from "@/lib/serviceWasteByLevel";
import { buildDashboardDayDetailRows } from "@/lib/buildDashboardDayDetailRows";
import { SCHOOL_LEVELS, type SchoolLevel } from "@/lib/schoolLevel";
import { readDashboardLunches } from "@/server/dashboardLunchRead";
import {
  buildRiskyDishesRanking,
  withPresentationRiskyDishes,
} from "@/lib/antiWasteRiskyDishes";
import { filterMetricsByLevel } from "@/lib/filterMetricsByLevel";

function resolveMetricLevel(level?: string | null): SchoolLevel {
  return level === "MATERNELLE" ? "MATERNELLE" : "PRIMAIRE";
}

function pct(num: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(num);
}

function explainDbCode(code?: string): string | null {
  if (!code) return null;
  if (code === "ECONNREFUSED" || code === "P1001") {
    return "Connexion refusée : aucun serveur PostgreSQL n’écoute à l’adresse du fichier .env (souvent localhost:5432). Démarre Postgres ou mets une DATABASE_URL cloud (Neon, etc.).";
  }
  if (code === "INIT") {
    return "Impossible d’initialiser le client base de données : vérifie DATABASE_URL et que Postgres accepte les connexions.";
  }
  if (code === "P2021" || code === "P2022") {
    return "Les tables n’existent pas encore sur cette base : exécute les migrations Prisma.";
  }
  return null;
}

function DbSetupHint({ code }: { code?: string }) {
  const hint = explainDbCode(code);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <h1 className="text-xl font-semibold tracking-tight text-amber-950">
          Base de données non prête
        </h1>
        <p className="mt-2 text-sm text-amber-900">
          PostgreSQL doit être joignable (<code className="rounded bg-amber-100 px-1">DATABASE_URL</code>)
          et les tables créées avec les migrations Prisma.
        </p>
        {hint ? (
          <p className="mt-3 rounded-xl bg-amber-100/80 px-3 py-2 text-sm text-amber-950">
            {hint}
          </p>
        ) : null}
        {code ? (
          <p className="mt-2 font-mono text-xs text-amber-800">
            Détail technique : {code}
          </p>
        ) : null}
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white p-4 text-sm text-zinc-700">
        <p className="font-medium text-zinc-900">À faire</p>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            Vérifie que Postgres tourne (local, Docker ou Neon) et que{" "}
            <code className="rounded bg-zinc-100 px-1">.env</code> pointe vers la bonne base.
          </li>
          <li>
            Applique les migrations :{" "}
            <code className="rounded bg-zinc-100 px-1">
              npx prisma migrate deploy
            </code>{" "}
            (prod / Neon) ou{" "}
            <code className="rounded bg-zinc-100 px-1">npm run prisma:migrate</code> en dev.
          </li>
          <li>Rafraîchis cette page.</li>
        </ol>
      </div>
    </div>
  );
}

function isPrismaKnownRequest(e: unknown): e is Prisma.PrismaClientKnownRequestError {
  return (
    typeof e === "object" &&
    e !== null &&
    "name" in e &&
    (e as { name: string }).name === "PrismaClientKnownRequestError"
  );
}

async function resolveDashboardSession(
  forcedRole: EstablishmentRole | null,
): Promise<EstablishmentSession> {
  if (forcedRole) {
    const session = await getEstablishmentSessionForRole(forcedRole);
    if (!session) {
      if (forcedRole === "ADMIN") {
        return redirectToEstablishmentLogin("/admin/dashboard");
      }
      redirect("/login");
    }
    return session;
  }
  const session = await getServerSession();
  if (!session) redirect("/login");
  return session;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return renderDashboard({ searchParams, forcedRole: "KITCHEN" });
}

export async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return renderDashboard({ searchParams, forcedRole: "ADMIN" });
}

async function renderDashboard({
  searchParams,
  forcedRole,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  forcedRole: EstablishmentRole | null;
}) {
  const sp = await searchParams;
  const days = sp.days === "30" ? 30 : 7;
  const levelRaw = Array.isArray(sp.level) ? sp.level[0] : sp.level;
  const levelFilter =
    levelRaw === "MATERNELLE" || levelRaw === "PRIMAIRE" ? levelRaw : "all";
  const viewRaw = Array.isArray(sp.view) ? sp.view[0] : sp.view;
  const cantinePlusRequested = viewRaw === "cantine-plus";

  const now = new Date();
  const start = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  start.setHours(0, 0, 0, 0);

  const session = await resolveDashboardSession(forcedRole);

  let services;
  let pulseRows: CantineServiceRow[] = [];
  let pulseWasteRows: CantineWasteDayRow[] = [];
  let wideServices: ServiceWithGroupMetrics[] = [];
  let dashboardStudents: Array<{
    id: string;
    allergens: string[];
    groupId: string;
  }> = [];
  let establishment: {
    ecoRestesServisTargetPct: number | null;
    ecoReductionTargetPct: number | null;
    ecoPeriodKind: EcoObjectivePeriod;
    ecoSchoolYearStartMonth: number;
    ecoSchoolYearStartDay: number;
  } | null = null;
  let ecoBounds = ecoObjectiveBounds(now, "CALENDAR_YEAR", 9, 1);
  /** 14 jours calendaires (incluant aujourd’hui) pour comparaison 7j vs 7j du CantinePulse */
  const pulseWindowDays = days === 30 ? 30 : 7;
  const pulseRangeStart = new Date(
    now.getTime() - (pulseWindowDays * 2 - 1) * 24 * 60 * 60 * 1000,
  );
  pulseRangeStart.setHours(0, 0, 0, 0);

  let activeGroupsList: Array<{
    id: string;
    name: string;
    schoolName: string;
    ecoRestesServisTargetPct: number | null;
    ecoReductionTargetPct: number | null;
  }> = [];
  let schoolNames: string[] = [];
  let antiWasteModeEnabled = false;
  let antiWasteTargetGPer100: number | null = null;
  let establishmentLabel = "";

  try {
    const toExclusive = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    toExclusive.setHours(0, 0, 0, 0);
    const ecoFromGuess = new Date(now);
    ecoFromGuess.setMonth(ecoFromGuess.getMonth() - 14);
    ecoFromGuess.setHours(0, 0, 0, 0);

    const [est, agList, schoolsList, antiWaste, establishmentRow, recent, ecoYear] =
      await Promise.all([
      getEstablishmentEcoSettings(db, session.establishmentId),
      getGroupsForAdmin(db, session.establishmentId, { activeOnly: true }),
      getSchoolsForAdmin(db, session.establishmentId),
      getEstablishmentAntiWasteSettings(db, session.establishmentId),
      db.establishment.findUnique({
        where: { id: session.establishmentId },
        select: { name: true, slug: true },
      }),
      readDashboardLunches(db, {
        establishmentId: session.establishmentId,
        from: pulseRangeStart,
        toExclusive,
      }),
      readDashboardLunches(db, {
        establishmentId: session.establishmentId,
        from: ecoFromGuess,
        toExclusive,
        metricsOnly: true,
      }),
    ]);
    establishmentLabel =
      establishmentRow?.name?.trim() ||
      establishmentRow?.slug?.trim() ||
      "";
    antiWasteModeEnabled = antiWaste.antiWasteModeEnabled;
    antiWasteTargetGPer100 = antiWaste.antiWasteTargetGPer100;
    establishment = est;
    activeGroupsList = agList;
    schoolNames = schoolsList.filter((s) => s.active).map((s) => s.name);

    ecoBounds = ecoObjectiveBounds(
      now,
      est?.ecoPeriodKind ?? "CALENDAR_YEAR",
      est?.ecoSchoolYearStartMonth ?? 9,
      est?.ecoSchoolYearStartDay ?? 1,
    );

    const lunches = recent.lunches;
    const studentRows = recent.students;
    wideServices = ecoYear.lunches.map((s) => ({
      date: s.date,
      mealType: s.mealType,
      wasteWeightG: s.wasteWeightG,
      metrics: s.metrics.map((m) => ({
        presentCount: m.presentCount,
        servedCount: m.servedCount,
        rabCount: m.rabCount,
        refusedCount: m.refusedCount,
        leftoversCount: m.leftoversCount,
        group: m.group
          ? {
              id: m.group.id,
              name: m.group.name,
              school: m.group.school,
              level:
                m.group.level === "MATERNELLE" ? ("MATERNELLE" as const) : ("PRIMAIRE" as const),
            }
          : undefined,
      })),
    }));
    services = lunches.filter((s) => s.date.getTime() >= start.getTime());
    dashboardStudents = studentRows;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientInitializationError) {
      return <DbSetupHint code="INIT" />;
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError || isPrismaKnownRequest(e)) {
      return (
        <DbSetupHint
          code={"code" in e ? String((e as { code: string }).code) : undefined}
        />
      );
    }
    if (e instanceof Error && /ECONNREFUSED|connect\s+ECONNREFUSED/i.test(e.message)) {
      return <DbSetupHint code="ECONNREFUSED" />;
    }
    throw e;
  }

  const totals = services.reduce(
    (acc, s) => {
      for (const m of filterMetricsByLevel(s.metrics, levelFilter)) {
        acc.present += m.presentCount;
        acc.served += m.servedCount;
        acc.rab += m.rabCount;
        acc.refused += m.refusedCount;
      }
      return acc;
    },
    { present: 0, served: 0, rab: 0, refused: 0 },
  );

  const refusalRate = totals.served > 0 ? totals.refused / totals.served : 0;
  const rabRate = totals.served > 0 ? totals.rab / totals.served : 0;
  const servedVsPresent = totals.present > 0 ? totals.served / totals.present : 0;

  let totalWasteWeightG = 0;
  let totalWasteMaternelleG = 0;
  let totalWastePrimaireG = 0;
  let servicesWithWaste = 0;
  for (const s of services) {
    const servedShare: Record<SchoolLevel, number> = {
      MATERNELLE: 0,
      PRIMAIRE: 0,
    };
    for (const m of s.metrics) {
      servedShare[resolveMetricLevel(m.group?.level)] += m.servedCount;
    }
    const matG = wasteWeightForLevel(s, "MATERNELLE", servedShare);
    const primG = wasteWeightForLevel(s, "PRIMAIRE", servedShare);
    totalWasteMaternelleG += matG;
    totalWastePrimaireG += primG;

    if (levelFilter === "MATERNELLE") {
      if (matG > 0) {
        totalWasteWeightG += matG;
        servicesWithWaste += 1;
      }
    } else if (levelFilter === "PRIMAIRE") {
      if (primG > 0) {
        totalWasteWeightG += primG;
        servicesWithWaste += 1;
      }
    } else if (s.wasteWeightG != null && s.wasteWeightG > 0) {
      totalWasteWeightG += s.wasteWeightG;
      servicesWithWaste += 1;
    }
  }
  const wasteGramsPer100Served =
    totals.served > 0 && totalWasteWeightG > 0
      ? (totalWasteWeightG / totals.served) * 100
      : null;

  const perDayRowsByLevel = {
    all: buildDashboardDayDetailRows(services, {
      levelFilter: "all",
      students: dashboardStudents,
    }),
    MATERNELLE: buildDashboardDayDetailRows(services, {
      levelFilter: "MATERNELLE",
      students: dashboardStudents,
    }),
    PRIMAIRE: buildDashboardDayDetailRows(services, {
      levelFilter: "PRIMAIRE",
      students: dashboardStudents,
    }),
  };
  const perDayRows = perDayRowsByLevel[levelFilter];

  const wastePerDay = new Map<string, { wasteWeightG: number; served: number }>();
  for (const s of services) {
    const key = formatServiceDateKey(s.date);
    const bucket = wastePerDay.get(key) ?? { wasteWeightG: 0, served: 0 };
    const servedShare: Record<SchoolLevel, number> = {
      MATERNELLE: 0,
      PRIMAIRE: 0,
    };
    for (const m of s.metrics) {
      servedShare[resolveMetricLevel(m.group?.level)] += m.servedCount;
    }
    for (const m of filterMetricsByLevel(s.metrics, levelFilter)) {
      bucket.served += m.servedCount;
    }
    if (levelFilter === "MATERNELLE") {
      bucket.wasteWeightG += wasteWeightForLevel(s, "MATERNELLE", servedShare);
    } else if (levelFilter === "PRIMAIRE") {
      bucket.wasteWeightG += wasteWeightForLevel(s, "PRIMAIRE", servedShare);
    } else if (s.wasteWeightG != null && s.wasteWeightG > 0) {
      bucket.wasteWeightG += s.wasteWeightG;
    }
    wastePerDay.set(key, bucket);
  }
  const wastePerDayRows = Array.from(wastePerDay.entries()).map(([date, v]) => ({
    date,
    ...v,
  }));

  /** Séries graphiques toujours séparées maternelle / primaire (indépendantes du filtre KPI). */
  const mealFlowByLevel: Record<
    SchoolLevel,
    Array<{
      date: string;
      present: number;
      served: number;
      rab: number;
      refused: number;
    }>
  > = { MATERNELLE: [], PRIMAIRE: [] };
  const wasteByLevel: Record<
    SchoolLevel,
    Array<{ date: string; wasteWeightG: number; served: number }>
  > = { MATERNELLE: [], PRIMAIRE: [] };

  {
    const mealMaps: Record<
      SchoolLevel,
      Map<string, { present: number; served: number; rab: number; refused: number }>
    > = {
      MATERNELLE: new Map(),
      PRIMAIRE: new Map(),
    };
    const wasteMaps: Record<
      SchoolLevel,
      Map<string, { wasteWeightG: number; served: number }>
    > = {
      MATERNELLE: new Map(),
      PRIMAIRE: new Map(),
    };

    for (const s of services) {
      const key = formatServiceDateKey(s.date);
      const servedShare: Record<SchoolLevel, number> = {
        MATERNELLE: 0,
        PRIMAIRE: 0,
      };

      for (const m of s.metrics) {
        const lvl = resolveMetricLevel(m.group?.level);
        const meal = mealMaps[lvl].get(key) ?? {
          present: 0,
          served: 0,
          rab: 0,
          refused: 0,
        };
        meal.present += m.presentCount;
        meal.served += m.servedCount;
        meal.rab += m.rabCount;
        meal.refused += m.refusedCount;
        mealMaps[lvl].set(key, meal);

        const waste = wasteMaps[lvl].get(key) ?? { wasteWeightG: 0, served: 0 };
        waste.served += m.servedCount;
        wasteMaps[lvl].set(key, waste);
        servedShare[lvl] += m.servedCount;
      }

      for (const lvl of SCHOOL_LEVELS) {
        const grams = wasteWeightForLevel(s, lvl, servedShare);
        if (grams <= 0) continue;
        const waste = wasteMaps[lvl].get(key) ?? { wasteWeightG: 0, served: 0 };
        waste.wasteWeightG += grams;
        wasteMaps[lvl].set(key, waste);
      }
    }

    for (const lvl of SCHOOL_LEVELS) {
      mealFlowByLevel[lvl] = Array.from(mealMaps[lvl].entries()).map(
        ([date, v]) => ({ date, ...v }),
      );
      wasteByLevel[lvl] = Array.from(wasteMaps[lvl].entries()).map(
        ([date, v]) => ({ date, ...v }),
      );
    }
  }

  pulseRows = servicesToCantinePulseRows(
    wideServices
      .filter((s) => s.date.getTime() >= pulseRangeStart.getTime())
      .map(
        (s): ServiceWithGroupMetrics => ({
          date: s.date,
          mealType: s.mealType,
          wasteWeightG: s.wasteWeightG,
          metrics: filterMetricsByLevel(s.metrics, levelFilter).map((m) => ({
            presentCount: m.presentCount,
            servedCount: m.servedCount,
            rabCount: m.rabCount,
            refusedCount: m.refusedCount,
            leftoversCount: m.leftoversCount,
            group: m.group
              ? {
                  id: m.group.id,
                  name: m.group.name,
                  school: m.group.school,
                  level: m.group.level,
                }
              : undefined,
          })),
        }),
      ),
  );

  pulseWasteRows = wastePerDayRows
    .filter((r) => r.wasteWeightG > 0)
    .map((r) => ({
      date: r.date,
      mealType: "LUNCH",
      wasteWeightG: r.wasteWeightG,
    }));
  const priorWasteRows = servicesToCantinePulseWasteRows(
    wideServices.filter((s) => {
      const t = s.date.getTime();
      return t >= pulseRangeStart.getTime() && t < start.getTime();
    }),
  );
  const wasteByDate = new Map<string, CantineWasteDayRow>();
  for (const row of [...priorWasteRows, ...pulseWasteRows]) {
    wasteByDate.set(row.date, row);
  }
  pulseWasteRows = Array.from(wasteByDate.values());

  function ecoSlice() {
    const y = sumServiceMetrics(wideServices, {
      mealType: MealType.LUNCH,
      fromInclusive: ecoBounds.currentStart,
      toExclusive: ecoBounds.currentEndExclusive,
    });
    const p = sumServiceMetrics(wideServices, {
      mealType: MealType.LUNCH,
      fromInclusive: ecoBounds.priorStart,
      toExclusive: ecoBounds.priorEndExclusive,
    });
    return {
      ytdLeftovers: y.leftovers,
      ytdServed: y.served,
      priorYtdLeftovers: p.leftovers,
    };
  }

  const wideForEco = wideServices.map((s) => ({
    date: s.date,
    mealType: s.mealType,
    metrics: s.metrics.flatMap((m) => {
      const groupId = m.group?.id;
      if (!groupId) return [];
      return [
        {
          groupId,
          presentCount: m.presentCount,
          servedCount: m.servedCount,
          rabCount: m.rabCount,
          refusedCount: m.refusedCount,
          leftoversCount: m.leftoversCount,
        },
      ];
    }),
  }));

  function ecoRowsForMeal(): DashboardEcoGroupRow[] {
    const est = establishment;
    if (activeGroupsList.length === 0) {
      const slice = ecoSlice();
      const r = est?.ecoRestesServisTargetPct ?? null;
      const rd = est?.ecoReductionTargetPct ?? null;
      if (r == null && rd == null) return [];
      return [
        {
          groupName: "Toutes les classes",
          restesServisTargetPct: r,
          reductionTargetPct: rd,
          ytd: { leftovers: slice.ytdLeftovers, served: slice.ytdServed },
          priorYtdLeftovers: slice.priorYtdLeftovers,
        },
      ];
    }
    return activeGroupsList
      .map((g) => {
      const y = sumServiceMetricsForGroup(wideForEco, {
        mealType: MealType.LUNCH,
        groupId: g.id,
        fromInclusive: ecoBounds.currentStart,
        toExclusive: ecoBounds.currentEndExclusive,
      });
      const p = sumServiceMetricsForGroup(wideForEco, {
        mealType: MealType.LUNCH,
        groupId: g.id,
        fromInclusive: ecoBounds.priorStart,
        toExclusive: ecoBounds.priorEndExclusive,
      });
      const restesEff = g.ecoRestesServisTargetPct ?? est?.ecoRestesServisTargetPct ?? null;
      const redEff = g.ecoReductionTargetPct ?? est?.ecoReductionTargetPct ?? null;
      return {
        groupName: formatGroupLabel(g.schoolName, g.name),
        restesServisTargetPct: restesEff,
        reductionTargetPct: redEff,
        ytd: { leftovers: y.leftovers, served: y.served },
        priorYtdLeftovers: p.leftovers,
      };
    })
      .filter((row) => row.restesServisTargetPct != null || row.reductionTargetPct != null);
  }

  const groups = ecoRowsForMeal();
  const hasEcoTargets = groups.some(
    (row) => row.restesServisTargetPct != null || row.reductionTargetPct != null,
  );

  const eco =
    session.role === "ADMIN" && hasEcoTargets
      ? {
          groups,
          periodTitle: ecoPeriodTitleFr(
            establishment?.ecoPeriodKind ?? "CALENDAR_YEAR",
            establishment?.ecoSchoolYearStartMonth ?? 9,
            establishment?.ecoSchoolYearStartDay ?? 1,
          ),
          restesParen: ecoRestesParenFr(establishment?.ecoPeriodKind ?? "CALENDAR_YEAR"),
          priorPhrase: ecoPriorPhraseFr(establishment?.ecoPeriodKind ?? "CALENDAR_YEAR"),
        }
      : null;

  const riskyDishOptions = { limit: 24, preferMain: false };
  const riskyDishes = buildRiskyDishesRanking(
    services.map((s) => {
      const dayServed = s.metrics.reduce((sum, m) => sum + m.servedCount, 0);
      const matG = wasteWeightForLevel(s, "MATERNELLE") ?? 0;
      const primG = wasteWeightForLevel(s, "PRIMAIRE") ?? 0;
      const waste =
        (s.wasteWeightG ?? 0) > 0 ? (s.wasteWeightG ?? 0) : matG + primG;
      const items = s.menu?.items ?? [];
      const servedMaternelle = s.metrics
        .filter((m) => m.group?.level === "MATERNELLE")
        .reduce((sum, m) => sum + m.servedCount, 0);
      const servedPrimaire = s.metrics
        .filter((m) => m.group?.level === "PRIMAIRE")
        .reduce((sum, m) => sum + m.servedCount, 0);
      return {
        wasteGramsPer100:
          dayServed > 0 && waste > 0 ? (waste / dayServed) * 100 : null,
        wasteMaternelleG: matG,
        wastePrimaireG: primG,
        servedMaternelle,
        servedPrimaire,
        menuLabels: items
          .filter((i) => i.label.trim().length > 0)
          .map((i) => i.label),
        mainLabels: items
          .filter((i) => i.category === "MAIN" && i.label.trim().length > 0)
          .map((i) => i.label),
        classes: s.metrics.map((m) => ({
          label: formatGroupLabel(m.group?.school?.name ?? "", m.group?.name ?? ""),
          level:
            m.group?.level === "MATERNELLE"
              ? ("MATERNELLE" as const)
              : ("PRIMAIRE" as const),
          served: m.servedCount,
        })),
      };
    }),
    antiWasteTargetGPer100,
    riskyDishOptions,
  );
  const riskyDishesForUi = withPresentationRiskyDishes(riskyDishes);

  const levelComparisonTotals = aggregateTotalsByLevel(
    services.flatMap((s) =>
      s.metrics.map((m) => ({
        level: m.group?.level,
        presentCount: m.presentCount,
        servedCount: m.servedCount,
        rabCount: m.rabCount,
        refusedCount: m.refusedCount,
      })),
    ),
  );

  return (
    <DashboardPanels
      days={days === 30 ? 30 : 7}
      schoolNames={schoolNames}
      role={session.role}
      establishmentId={session.establishmentId}
      establishmentLabel={establishmentLabel}
      exportYear={now.getFullYear()}
      levelFilter={levelFilter}
      cantinePlusRequested={cantinePlusRequested}
      pulseRows={pulseRows}
      pulseWasteRows={pulseWasteRows}
      eco={eco}
      totals={totals}
      refusalRatePct={pct(refusalRate)}
      rabRatePct={pct(rabRate)}
      servedVsPresentPct={pct(servedVsPresent)}
      totalWasteWeightG={totalWasteWeightG}
      totalWasteMaternelleG={totalWasteMaternelleG}
      totalWastePrimaireG={totalWastePrimaireG}
      servicesWithWaste={servicesWithWaste}
      wasteGramsPer100Served={wasteGramsPer100Served}
      perDayRows={perDayRows}
      perDayRowsByLevel={perDayRowsByLevel}
      mealFlowByLevel={mealFlowByLevel}
      wasteByLevel={wasteByLevel}
      levelComparisonTotals={levelComparisonTotals}
      antiWasteModeEnabled={antiWasteModeEnabled}
      antiWasteTargetGPer100={antiWasteTargetGPer100}
      establishmentEco={establishment}
      riskyDishes={
        session.role === "ADMIN" ? riskyDishesForUi : riskyDishes
      }
    />
  );
}

