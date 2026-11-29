"use client";

import type { ReactNode } from "react";
import { Download, Landmark, Scale, Target } from "lucide-react";
import type { MayorWasteSnapshot } from "@/lib/mayorWasteSnapshot";
import { downloadMayorWastePdf } from "@/lib/downloadMayorWastePdf";
import { cn } from "@/lib/utils";

export function MayorWasteCard({
  snap,
  establishmentLabel = "",
}: {
  snap: MayorWasteSnapshot;
  establishmentLabel?: string;
}) {
  const vsLabel =
    snap.vsTargetPct == null
      ? "Pesées à compléter"
      : snap.inTarget
        ? "Dans l’objectif"
        : "Au-dessus de l’objectif";
  const vsValue =
    snap.vsTargetPct == null
      ? "—"
      : `${snap.vsTargetPct > 0 ? "+" : ""}${snap.vsTargetPct.toLocaleString("fr-FR")} %`;

  return (
    <section className="rounded-[28px] bg-[#0d3b2e] p-5 text-white shadow-[0_18px_40px_-18px_rgba(13,59,46,0.55)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/60">
            <Landmark className="size-3.5" aria-hidden />
            Vue collectivité
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Trois chiffres pour piloter
          </h2>
          <p className="mt-1 text-sm font-medium text-white/75">
            {snap.days} derniers jours
            {establishmentLabel ? ` · ${establishmentLabel}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadMayorWastePdf(snap, { establishmentLabel })
          }
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#0d3b2e] shadow-sm transition hover:bg-zinc-100"
        >
          <Download className="size-4" aria-hidden />
          Exporter
        </button>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <MayorStat
          icon={<Scale className="size-5" strokeWidth={2.2} aria-hidden />}
          kicker="Déchets"
          value={`${snap.wasteKg.toLocaleString("fr-FR")} kg`}
          hint={
            snap.servicesWithWaste > 0
              ? `${snap.servicesWithWaste} service${snap.servicesWithWaste > 1 ? "s" : ""} pesé${snap.servicesWithWaste > 1 ? "s" : ""}`
              : "Aucune pesée sur la période"
          }
        />
        <MayorStat
          icon={
            <span className="text-lg font-extrabold" aria-hidden>
              €
            </span>
          }
          kicker="Coût denrée estimé"
          value={`${snap.euroEstimate.toLocaleString("fr-FR")} €`}
          hint={`${snap.euroPerKg} € / kg jeté`}
        />
        <MayorStat
          icon={<Target className="size-5" strokeWidth={2.2} aria-hidden />}
          kicker={vsLabel}
          value={vsValue}
          hint={`Plafond ${snap.targetGPer100} g / 100${
            snap.gramsPer100 != null
              ? ` · actuel ${Math.round(snap.gramsPer100)} g`
              : ""
          }`}
          tone={
            snap.inTarget == null ? "neutral" : snap.inTarget ? "ok" : "alert"
          }
        />
      </div>
    </section>
  );
}

function MayorStat({
  icon,
  kicker,
  value,
  hint,
  tone = "neutral",
}: {
  icon: ReactNode;
  kicker: string;
  value: string;
  hint: string;
  tone?: "neutral" | "ok" | "alert";
}) {
  return (
    <div
      className={cn(
        "rounded-[1.35rem] px-4 py-4",
        tone === "ok" && "bg-emerald-400/20",
        tone === "alert" && "bg-rose-400/20",
        tone === "neutral" && "bg-white/10",
      )}
    >
      <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/70">
        <span className="flex size-8 items-center justify-center rounded-xl bg-white/15">
          {icon}
        </span>
        {kicker}
      </p>
      <p className="mt-3 font-display text-3xl font-extrabold tabular-nums tracking-tight">
        {value}
      </p>
      <p className="mt-1 text-sm font-medium text-white/70">{hint}</p>
    </div>
  );
}
