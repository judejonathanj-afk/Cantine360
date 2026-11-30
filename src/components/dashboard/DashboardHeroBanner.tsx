import { Building2 } from "lucide-react";
import { DashboardProfileAvatar } from "@/components/dashboard/DashboardProfileAvatar";
import type { MayorWasteSnapshot } from "@/lib/mayorWasteSnapshot";

export function DashboardHeroBanner({
  schoolNames,
  days,
  isKitchen,
  establishmentId,
  establishmentLabel = "",
  mayorSnap = null,
}: {
  schoolNames: string[];
  days: 7 | 30;
  isKitchen: boolean;
  establishmentId: string;
  establishmentLabel?: string;
  mayorSnap?: MayorWasteSnapshot | null;
}) {
  const adminWelcomeTitle = establishmentLabel
    ? `Bienvenue, espace admin — ${establishmentLabel}`
    : "Bienvenue sur votre espace admin";

  return (
    <section className="relative overflow-hidden rounded-[28px] bg-white text-zinc-900 shadow-[0_18px_40px_-18px_rgba(24,24,27,0.18)] ring-1 ring-zinc-200">
      <svg
        className="pointer-events-none absolute inset-y-0 right-0 z-0 h-full w-[min(48%,32rem)]"
        viewBox="0 0 480 240"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          fill="#86efac"
          d="M170 0C100 42 210 72 130 118C55 158 200 182 120 222C90 238 150 240 110 240H480V0H170Z"
        />
        <path
          fill="#16a34a"
          d="M250 0C175 48 290 78 200 128C125 170 275 196 190 228C165 240 210 240 180 240H480V0H250Z"
        />
      </svg>

      <div className="relative z-10 px-6 py-6 sm:px-8 sm:py-7">
        <div className="min-w-0 max-w-xl lg:max-w-3xl">
          <div className="flex items-center gap-4">
            {isKitchen ? (
              <DashboardProfileAvatar establishmentId={establishmentId} variant="banner" />
            ) : (
              <span className="flex size-16 shrink-0 items-center justify-center rounded-full border-4 border-zinc-200 bg-white text-emerald-600 shadow-sm">
                <Building2 className="size-8" aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              <h1
                className={
                  isKitchen
                    ? "font-display text-3xl font-extrabold leading-none tracking-tight sm:text-4xl"
                    : "font-display text-3xl font-extrabold leading-none tracking-tight text-[#0d3b2e] sm:text-4xl"
                }
              >
                {isKitchen ? "Vue cuisine" : adminWelcomeTitle}
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base">
                {isKitchen
                  ? `Aperçu du jour et évolution des déchets sur les ${days} derniers jours.`
                  : `Vue collectivité : kilos jetés, coût denrée estimé, écart à l’objectif — ${days} jours.`}
              </p>
            </div>
          </div>

          {!isKitchen && mayorSnap ? (
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              <HeroMayorStat
                kicker="Déchets"
                value={`${mayorSnap.wasteKg.toLocaleString("fr-FR")} kg`}
              />
              <HeroMayorStat
                kicker="Coût denrée estimé"
                value={`${mayorSnap.euroEstimate.toLocaleString("fr-FR")} €`}
              />
              <HeroMayorStat
                kicker={
                  mayorSnap.vsTargetPct == null
                    ? "Objectif"
                    : mayorSnap.inTarget
                      ? "Dans l’objectif"
                      : "Au-dessus de l’objectif"
                }
                value={
                  mayorSnap.vsTargetPct == null
                    ? "—"
                    : `${mayorSnap.vsTargetPct > 0 ? "+" : ""}${mayorSnap.vsTargetPct.toLocaleString("fr-FR")} %`
                }
              />
            </div>
          ) : null}

          {schoolNames.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                <Building2 className="size-3.5" aria-hidden />
                Écoles suivies
              </span>
              <span className="mx-1 hidden h-4 w-px bg-zinc-300 sm:inline-block" aria-hidden />
              {schoolNames.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center rounded-full bg-[#fff6ea] px-3.5 py-1.5 text-sm font-extrabold tracking-tight text-[#7a3a0c] shadow-sm"
                >
                  {s}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function HeroMayorStat({ kicker, value }: { kicker: string; value: string }) {
  return (
    <div className="rounded-2xl bg-[#0d3b2e] px-4 py-3 text-white shadow-sm">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/65">
        {kicker}
      </p>
      <p className="mt-1 font-display text-2xl font-extrabold tabular-nums tracking-tight">
        {value}
      </p>
    </div>
  );
}
