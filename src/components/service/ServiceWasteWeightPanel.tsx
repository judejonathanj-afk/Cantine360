"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Baby,
  ChevronDown,
  CloudOff,
  GraduationCap,
  Scale,
  Trash2,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatKgFromGrams } from "@/lib/serviceGrammage";
import { totalWasteFromLevels } from "@/lib/serviceWasteByLevel";
import { schoolLevelLabelFr, type SchoolLevel } from "@/lib/schoolLevel";
import {
  enqueueWasteSave,
  getQueuedWaste,
  removeQueuedWaste,
} from "@/lib/offlineWasteQueue";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useQueuedMetrics } from "@/hooks/useQueuedMetrics";
import { overlayQueuedCounts } from "@/lib/mergeQueuedMetrics";
import { buildEndOfServiceBilanTips } from "@/lib/antiWasteEndOfServiceBilan";
import { buildTomorrowKitchenOrder } from "@/lib/tomorrowKitchenOrder";
import { AntiWasteEndOfServiceBilan } from "@/components/service/AntiWasteEndOfServiceBilan";
import { ServiceSaisieOverlay } from "@/components/service/ServiceSaisieOverlay";
import { WASTE_SAVED_EVENT } from "@/components/service/ServiceAntiWasteInsightPanel";
import { cn } from "@/lib/utils";

function gramsToInput(grams: number | null): string {
  if (grams == null || grams <= 0) return "";
  return String(grams);
}

function parseGramsInput(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

type LevelWeights = {
  MATERNELLE: number | null;
  PRIMAIRE: number | null;
};

function hasPositiveWaste(levels: LevelWeights): boolean {
  return (
    (levels.MATERNELLE != null && levels.MATERNELLE > 0) ||
    (levels.PRIMAIRE != null && levels.PRIMAIRE > 0)
  );
}

const LEVEL_PANEL: Record<
  SchoolLevel,
  { shell: string; icon: typeof Baby; iconWrap: string }
> = {
  MATERNELLE: {
    shell: "bg-emerald-50",
    icon: Baby,
    iconWrap: "bg-emerald-600 text-white",
  },
  PRIMAIRE: {
    shell: "bg-sky-50",
    icon: GraduationCap,
    iconWrap: "bg-sky-600 text-white",
  },
};

export function ServiceWasteWeightPanel({
  serviceId,
  initialWasteWeightG,
  initialWasteWeightMaternelleG,
  initialWasteWeightPrimaireG,
  antiWasteModeEnabled = false,
  servedCount = 0,
  rabCount = 0,
  refusedCount = 0,
  classCounts,
  targetGPer100 = null,
  mainLabels = [],
  allLabels = [],
  className,
}: {
  serviceId: string;
  initialWasteWeightG: number | null;
  initialWasteWeightMaternelleG?: number | null;
  initialWasteWeightPrimaireG?: number | null;
  antiWasteModeEnabled?: boolean;
  servedCount?: number;
  rabCount?: number;
  refusedCount?: number;
  classCounts?: Array<{
    groupId: string;
    level: "MATERNELLE" | "PRIMAIRE";
    presentCount: number;
    servedCount: number;
    rabCount: number;
    refusedCount: number;
  }>;
  targetGPer100?: number | null;
  mainLabels?: string[];
  allLabels?: string[];
  className?: string;
}) {
  const online = useOnlineStatus();
  const queued = useQueuedMetrics(serviceId);
  const liveTotals = useMemo(() => {
    if (!classCounts || classCounts.length === 0) {
      return { servedCount, rabCount, refusedCount };
    }
    const rows = overlayQueuedCounts(classCounts, queued);
    return {
      servedCount: rows.reduce((sum, row) => sum + row.servedCount, 0),
      rabCount: rows.reduce((sum, row) => sum + row.rabCount, 0),
      refusedCount: rows.reduce((sum, row) => sum + row.refusedCount, 0),
    };
  }, [classCounts, queued, servedCount, rabCount, refusedCount]);
  const initialLevels = (): LevelWeights => {
    const mat = initialWasteWeightMaternelleG ?? null;
    const prim = initialWasteWeightPrimaireG ?? null;
    if (mat != null || prim != null) {
      return { MATERNELLE: mat, PRIMAIRE: prim };
    }
    return { MATERNELLE: null, PRIMAIRE: null };
  };

  const [saved, setSaved] = useState<LevelWeights>(initialLevels);
  const [matInput, setMatInput] = useState(() =>
    gramsToInput(initialLevels().MATERNELLE),
  );
  const [primInput, setPrimInput] = useState(() =>
    gramsToInput(initialLevels().PRIMAIRE),
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error" | "offline">(
    "idle",
  );
  const [savedAck, setSavedAck] = useState(() => hasPositiveWaste(initialLevels()));
  const [panelOpen, setPanelOpen] = useState(false);

  const parsedMat = parseGramsInput(matInput);
  const parsedPrim = parseGramsInput(primInput);
  const invalidMat = matInput.trim() !== "" && parsedMat === null;
  const invalidPrim = primInput.trim() !== "" && parsedPrim === null;
  const dirty =
    parsedMat !== saved.MATERNELLE || parsedPrim !== saved.PRIMAIRE;
  const canSave =
    dirty && !invalidMat && !invalidPrim && status !== "saving";

  const totalSaved =
    totalWasteFromLevels(saved.MATERNELLE, saved.PRIMAIRE) ??
    (initialWasteWeightG != null &&
    saved.MATERNELLE == null &&
    saved.PRIMAIRE == null
      ? initialWasteWeightG
      : 0);

  useEffect(() => {
    const queued = getQueuedWaste(serviceId);
    if (queued) {
      const next = {
        MATERNELLE: queued.waste.wasteWeightMaternelleG,
        PRIMAIRE: queued.waste.wasteWeightPrimaireG,
      };
      setSaved(next);
      setMatInput(gramsToInput(next.MATERNELLE));
      setPrimInput(gramsToInput(next.PRIMAIRE));
      setStatus("offline");
      setSavedAck(hasPositiveWaste(next));
      return;
    }
    const next = initialLevels();
    setSaved(next);
    setMatInput(gramsToInput(next.MATERNELLE));
    setPrimInput(gramsToInput(next.PRIMAIRE));
    setStatus("idle");
    setSavedAck(hasPositiveWaste(next));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on service / props change
  }, [
    serviceId,
    initialWasteWeightG,
    initialWasteWeightMaternelleG,
    initialWasteWeightPrimaireG,
  ]);

  useEffect(() => {
    if (dirty) setSavedAck(false);
  }, [dirty]);

  const save = useCallback(async () => {
    if (invalidMat || invalidPrim) {
      setStatus("error");
      return false;
    }

    const payload = {
      wasteWeightMaternelleG: parsedMat,
      wasteWeightPrimaireG: parsedPrim,
    };

    if (!online) {
      enqueueWasteSave(serviceId, payload);
      setSaved({ MATERNELLE: parsedMat, PRIMAIRE: parsedPrim });
      setStatus("offline");
      setSavedAck(true);
      window.dispatchEvent(
        new CustomEvent(WASTE_SAVED_EVENT, {
          detail: {
            serviceId,
            wasteWeightMaternelleG: parsedMat,
            wasteWeightPrimaireG: parsedPrim,
          },
        }),
      );
      return true;
    }

    setStatus("saving");
    try {
      const res = await fetch(`/api/services/${serviceId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        enqueueWasteSave(serviceId, payload);
        setSaved({ MATERNELLE: parsedMat, PRIMAIRE: parsedPrim });
        setStatus("offline");
        setSavedAck(true);
        window.dispatchEvent(
          new CustomEvent(WASTE_SAVED_EVENT, {
            detail: {
              serviceId,
              wasteWeightMaternelleG: parsedMat,
              wasteWeightPrimaireG: parsedPrim,
            },
          }),
        );
        return false;
      }
      const data = (await res.json()) as {
        service: {
          wasteWeightG: number | null;
          wasteWeightMaternelleG: number | null;
          wasteWeightPrimaireG: number | null;
        };
      };
      const next: LevelWeights = {
        MATERNELLE: data.service.wasteWeightMaternelleG,
        PRIMAIRE: data.service.wasteWeightPrimaireG,
      };
      removeQueuedWaste(serviceId);
      setSaved(next);
      setMatInput(gramsToInput(next.MATERNELLE));
      setPrimInput(gramsToInput(next.PRIMAIRE));
      setStatus("saved");
      setSavedAck(true);
      window.dispatchEvent(
        new CustomEvent(WASTE_SAVED_EVENT, {
          detail: {
            serviceId,
            wasteWeightMaternelleG: next.MATERNELLE,
            wasteWeightPrimaireG: next.PRIMAIRE,
          },
        }),
      );
      window.setTimeout(() => setStatus("idle"), 800);
      return true;
    } catch {
      enqueueWasteSave(serviceId, payload);
      setSaved({ MATERNELLE: parsedMat, PRIMAIRE: parsedPrim });
      setStatus("offline");
      setSavedAck(true);
      window.dispatchEvent(
        new CustomEvent(WASTE_SAVED_EVENT, {
          detail: {
            serviceId,
            wasteWeightMaternelleG: parsedMat,
            wasteWeightPrimaireG: parsedPrim,
          },
        }),
      );
      return false;
    }
  }, [online, serviceId, invalidMat, invalidPrim, parsedMat, parsedPrim]);

  const parsedTotal = totalWasteFromLevels(parsedMat, parsedPrim);

  const gramsPer100Today =
    liveTotals.servedCount > 0 && totalSaved > 0
      ? (totalSaved / liveTotals.servedCount) * 100
      : null;
  const showBilan = totalSaved > 0;
  const bilanTips = showBilan
    ? buildEndOfServiceBilanTips({
          wasteWeightG: totalSaved,
          served: liveTotals.servedCount,
          rab: liveTotals.rabCount,
          refused: liveTotals.refusedCount,
          targetGPer100,
          mainLabels,
          allLabels,
        })
    : [];
  const tomorrowOrder = showBilan
    ? buildTomorrowKitchenOrder({
        currentMainLabels: mainLabels,
        currentMenuLabels: allLabels,
        gramsPer100Today,
        targetGPer100,
      })
    : null;

  const statusMessage = invalidMat || invalidPrim ? (
    "Saisissez un nombre de grammes valide"
  ) : status === "offline" ? (
    <>
      <CloudOff className="h-3.5 w-3.5" aria-hidden />
      Hors ligne — saisie gardée sur cet appareil, sync au retour du réseau
    </>
  ) : status === "error" ? (
    "Erreur à l’enregistrement — réessayez"
  ) : dirty ? (
    "Modifications non enregistrées"
  ) : savedAck ? (
    "Vous pouvez modifier et ré-enregistrer si besoin"
  ) : (
    "Appuyez sur Enregistrer après les pesées"
  );

  const shownTotal = parsedTotal ?? totalSaved;

  useEffect(() => {
    function openPanel() {
      setPanelOpen(true);
    }
    window.addEventListener("cantine360-open-waste", openPanel);
    if (typeof window !== "undefined" && window.location.hash === "#poids-dechets") {
      setPanelOpen(true);
    }
    return () => window.removeEventListener("cantine360-open-waste", openPanel);
  }, []);

  return (
    <div
      id="poids-dechets"
      className={cn("mx-auto max-w-6xl scroll-mt-28 space-y-4 px-1 sm:space-y-6 sm:px-2", className)}
    >
      <section className="overflow-hidden rounded-[28px] bg-[#0d3b2e] shadow-[0_12px_32px_rgba(13,59,46,0.28)] transition-transform duration-200 ease-out hover:z-10 hover:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100">
        <button
          type="button"
          onClick={() => setPanelOpen((open) => !open)}
          aria-expanded={panelOpen}
          className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-white/5 sm:gap-4 sm:px-5 sm:py-4"
        >
          <span
            className="flex size-14 shrink-0 items-center justify-center rounded-[20px] bg-white shadow-[0_4px_12px_rgba(0,0,0,0.12)] sm:size-[3.75rem]"
            aria-hidden
          >
            <span className="flex size-11 items-center justify-center rounded-[14px] bg-[#f6c9d6] text-[#7a2d45] sm:size-12 sm:rounded-2xl">
              <Trash2 className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.25} />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">
              Fin de service
            </span>
            <span
              id="saisie-dechets-title"
              className="block text-base font-extrabold tracking-tight text-white sm:text-lg"
            >
              {panelOpen ? "Masquer le poids des déchets" : "Ouvrir le poids des déchets"}
            </span>
            <span className="mt-0.5 block text-sm leading-snug text-white/80">
              {!panelOpen && shownTotal > 0
                ? `${shownTotal.toLocaleString("fr-FR")} g (${formatKgFromGrams(shownTotal)}) — `
                : null}
              Après le repas, saisissez le poids des bacs en grammes (maternelle et
              primaire), puis Enregistrer.
            </span>
          </span>
          <ChevronDown
            className={cn(
              "h-5 w-5 shrink-0 text-white/70 transition-transform duration-200",
              panelOpen && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      </section>

      <ServiceSaisieOverlay
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        labelledBy="poids-dechets-overlay-title"
        fillViewport
        className="mx-auto w-full max-w-6xl"
        chrome={
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="poids-dechets-overlay-title"
                className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-white sm:text-2xl"
              >
                <Trash2 className="h-7 w-7 shrink-0" strokeWidth={2.25} aria-hidden />
                Les déchets
              </h2>
              <p className="mt-1 text-sm font-medium leading-snug text-white/85 sm:text-base">
                Après le repas, saisissez le poids des bacs en grammes (maternelle et primaire).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Fermer"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition hover:bg-white/25"
            >
              <X className="h-6 w-6" strokeWidth={2.5} aria-hidden />
            </button>
          </div>
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="rounded-2xl bg-[#37784a] px-8 py-2.5 text-sm font-bold text-white shadow-sm transition duration-200 hover:z-10 hover:scale-105 hover:bg-[#2f6840] active:scale-[0.98] active:bg-[#275636] motion-reduce:hover:scale-100"
            >
              {savedAck && !dirty ? "Retour au service" : "Fermer"}
            </button>
          </div>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-[24px] border border-zinc-200/80 bg-[#d6ef98] p-2.5 shadow-[0_24px_60px_rgba(24,24,27,0.28)] sm:p-3">
            <div className="rounded-2xl border border-zinc-200 bg-white shadow-md">
      <div className="flex items-center gap-3 bg-[#1e2a3a] px-4 py-4 text-white sm:px-5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/20">
          <Trash2 className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-tight sm:text-xl">Poids des déchets</h2>
          <p className="mt-0.5 text-sm text-white/75">
            Après le service — une pesée par cycle (maternelle / primaire)
          </p>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div className="mx-auto flex w-full max-w-sm items-center justify-center gap-3 rounded-xl border border-zinc-300/80 bg-white px-4 py-3.5 text-zinc-950 shadow-sm">
          <Scale className="h-5 w-5 text-zinc-700" aria-hidden />
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-700">
              Total
            </p>
            <p className="text-2xl font-extrabold leading-none text-zinc-950 sm:text-3xl">
              {shownTotal.toLocaleString("fr-FR")} g{" "}
              <span className="text-base font-semibold text-zinc-700 sm:text-lg">
                ({formatKgFromGrams(shownTotal)})
              </span>
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {(["MATERNELLE", "PRIMAIRE"] as const).map((level) => {
            const value = level === "MATERNELLE" ? matInput : primInput;
            const setValue = level === "MATERNELLE" ? setMatInput : setPrimInput;
            const parsed = level === "MATERNELLE" ? parsedMat : parsedPrim;
            const tone = LEVEL_PANEL[level];
            const Icon = tone.icon;
            return (
              <div
                key={level}
                className={cn(
                  "rounded-xl border border-zinc-900/10 px-4 py-4 shadow-sm",
                  tone.shell,
                )}
              >
                <div className="mb-3 flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                      tone.iconWrap,
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <Label
                    htmlFor={`waste-${level}-${serviceId}`}
                    className="text-base font-extrabold text-zinc-950 sm:text-lg"
                  >
                    {schoolLevelLabelFr(level)} (g)
                  </Label>
                </div>
                <Input
                  id={`waste-${level}-${serviceId}`}
                  type="text"
                  inputMode="numeric"
                  placeholder="Ex. 4200"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className="h-12 border-2 border-zinc-300 bg-white text-center text-lg font-bold text-zinc-950 shadow-sm placeholder:text-zinc-400"
                />
                <p className="mt-2 text-center text-sm font-semibold text-zinc-800">
                  {parsed != null && parsed > 0
                    ? `= ${formatKgFromGrams(parsed)}`
                    : "Pesée du bac / zone"}
                </p>
              </div>
            );
          })}
        </div>

        <p className="flex items-center justify-center gap-1.5 pb-1 text-center text-sm font-semibold text-zinc-800">
          {statusMessage}
        </p>

        <div className="flex flex-col items-end gap-2 pt-1">
          {savedAck && !dirty ? (
            <p className="w-full text-center text-base font-bold text-emerald-800" role="status">
              Déchets enregistrés
            </p>
          ) : null}
          <button
            type="button"
            disabled={!canSave}
            onClick={() => void save()}
            className="rounded-2xl bg-[#37784a] px-8 py-2.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(55,120,74,0.35)] transition duration-200 hover:z-10 hover:scale-105 hover:bg-[#2f6840] active:scale-[0.98] active:bg-[#275636] disabled:cursor-not-allowed disabled:bg-[#37784a]/55 disabled:text-white disabled:shadow-none disabled:hover:scale-100 motion-reduce:hover:scale-100"
          >
            {status === "saving"
              ? "Enregistrement…"
              : savedAck && !dirty
                ? "Enregistré"
                : "Enregistrer"}
          </button>
        </div>
      </div>
            </div>

            {bilanTips.length > 0 || tomorrowOrder ? (
              <div className="mt-3">
                <AntiWasteEndOfServiceBilan tips={bilanTips} order={tomorrowOrder} />
              </div>
            ) : null}
        </div>
      </ServiceSaisieOverlay>

    </div>
  );
}
