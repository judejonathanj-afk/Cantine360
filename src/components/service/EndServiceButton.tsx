"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { rememberActiveServiceId } from "@/lib/activeService";
import { flushMetricsQueue } from "@/lib/offlineMetricsQueue";
import { overlayQueuedCounts } from "@/lib/mergeQueuedMetrics";
import { getQueuedWaste } from "@/lib/offlineWasteQueue";
import { useQueuedMetrics } from "@/hooks/useQueuedMetrics";
import { WASTE_SAVED_EVENT } from "@/components/service/ServiceAntiWasteInsightPanel";
import { ServiceEndFicheCard } from "@/components/service/ServiceEndFicheCard";
import { isServiceWeighComplete } from "@/lib/serviceWeighComplete";
import { schoolLevelLabelFr } from "@/lib/schoolLevel";
import { totalWasteFromLevels } from "@/lib/serviceWasteByLevel";
import { buildEndOfServiceBilanTips } from "@/lib/antiWasteEndOfServiceBilan";
import { buildTomorrowKitchenOrder } from "@/lib/tomorrowKitchenOrder";

type ClassCount = {
  groupId: string;
  level: "MATERNELLE" | "PRIMAIRE";
  presentCount: number;
  servedCount: number;
  rabCount: number;
  refusedCount: number;
};

type Props = {
  className?: string;
  compact?: boolean;
  capsule?: boolean;
  banner?: boolean;
  serviceId?: string;
  classCounts?: ClassCount[];
  initialWasteWeightMaternelleG?: number | null;
  initialWasteWeightPrimaireG?: number | null;
  targetGPer100?: number | null;
  mainLabels?: string[];
  allLabels?: string[];
};

type WasteSavedDetail = {
  serviceId?: string;
  wasteWeightMaternelleG?: number | null;
  wasteWeightPrimaireG?: number | null;
};

export function EndServiceButton({
  className,
  compact = false,
  capsule = false,
  banner = false,
  serviceId,
  classCounts = [],
  initialWasteWeightMaternelleG = null,
  initialWasteWeightPrimaireG = null,
  targetGPer100 = null,
  mainLabels = [],
  allLabels = [],
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [ficheOpen, setFicheOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ficheRef = useRef<HTMLDivElement>(null);
  const queued = useQueuedMetrics(serviceId ?? "");
  const [remoteCounts, setRemoteCounts] = useState<ClassCount[]>([]);
  const [waste, setWaste] = useState({
    MATERNELLE: initialWasteWeightMaternelleG,
    PRIMAIRE: initialWasteWeightPrimaireG,
  });

  useEffect(() => {
    setWaste({
      MATERNELLE: initialWasteWeightMaternelleG,
      PRIMAIRE: initialWasteWeightPrimaireG,
    });
  }, [initialWasteWeightMaternelleG, initialWasteWeightPrimaireG, serviceId]);

  useEffect(() => {
    if (!serviceId || classCounts.length > 0) return;
    let cancelled = false;
    void fetch(`/api/services/${serviceId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: {
        service?: {
          wasteWeightMaternelleG?: number | null;
          wasteWeightPrimaireG?: number | null;
          metrics?: Array<{
            groupId: string;
            servedCount: number;
            presentCount: number;
            rabCount: number;
            refusedCount: number;
            group?: { level?: string | null };
          }>;
        };
      } | null) => {
        if (cancelled || !body?.service) return;
        const metrics = body.service.metrics ?? [];
        setRemoteCounts(
          metrics.map((m) => ({
            groupId: m.groupId,
            level: m.group?.level === "MATERNELLE" ? "MATERNELLE" : "PRIMAIRE",
            presentCount: m.presentCount,
            servedCount: m.servedCount,
            rabCount: m.rabCount,
            refusedCount: m.refusedCount,
          })),
        );
        setWaste((prev) => ({
          MATERNELLE:
            prev.MATERNELLE ?? body.service?.wasteWeightMaternelleG ?? null,
          PRIMAIRE: prev.PRIMAIRE ?? body.service?.wasteWeightPrimaireG ?? null,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [serviceId, classCounts.length]);

  useEffect(() => {
    if (!serviceId) return;
    const queuedWaste = getQueuedWaste(serviceId);
    if (queuedWaste) {
      setWaste({
        MATERNELLE: queuedWaste.waste.wasteWeightMaternelleG,
        PRIMAIRE: queuedWaste.waste.wasteWeightPrimaireG,
      });
    }
    const onSaved = (event: Event) => {
      const detail = (event as CustomEvent<WasteSavedDetail>).detail;
      if (detail?.serviceId !== serviceId) return;
      setWaste({
        MATERNELLE: detail.wasteWeightMaternelleG ?? null,
        PRIMAIRE: detail.wasteWeightPrimaireG ?? null,
      });
    };
    window.addEventListener(WASTE_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(WASTE_SAVED_EVENT, onSaved);
  }, [serviceId]);

  useEffect(() => {
    if (!ficheOpen) return;
    ficheRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [ficheOpen]);

  const effectiveCounts = classCounts.length > 0 ? classCounts : remoteCounts;

  const liveTotals = useMemo(() => {
    const rows = overlayQueuedCounts(effectiveCounts, queued);
    const servedMaternelle = rows
      .filter((row) => row.level === "MATERNELLE")
      .reduce((sum, row) => sum + row.servedCount, 0);
    const servedPrimaire = rows
      .filter((row) => row.level === "PRIMAIRE")
      .reduce((sum, row) => sum + row.servedCount, 0);
    return {
      servedMaternelle,
      servedPrimaire,
      served: servedMaternelle + servedPrimaire,
      rab: rows.reduce((sum, row) => sum + row.rabCount, 0),
      refused: rows.reduce((sum, row) => sum + row.refusedCount, 0),
    };
  }, [effectiveCounts, queued]);
  const servedByLevel = {
    MATERNELLE: liveTotals.servedMaternelle,
    PRIMAIRE: liveTotals.servedPrimaire,
  };
  const wasteTotalG =
    totalWasteFromLevels(waste.MATERNELLE, waste.PRIMAIRE) ?? 0;
  const gramsPer100Today =
    liveTotals.served > 0 && wasteTotalG > 0
      ? (wasteTotalG / liveTotals.served) * 100
      : null;
  const bilanTips =
    wasteTotalG > 0
      ? buildEndOfServiceBilanTips({
          wasteWeightG: wasteTotalG,
          served: liveTotals.served,
          rab: liveTotals.rab,
          refused: liveTotals.refused,
          targetGPer100,
          mainLabels,
          allLabels,
        })
      : [];
  const tomorrowOrder =
    wasteTotalG > 0
      ? buildTomorrowKitchenOrder({
          currentMainLabels: mainLabels,
          currentMenuLabels: allLabels,
          gramsPer100Today,
          targetGPer100,
        })
      : null;

  const showFiche = banner && Boolean(serviceId);
  const weighNeeds = [
    {
      level: "MATERNELLE" as const,
      served: servedByLevel.MATERNELLE,
      wasteG: waste.MATERNELLE,
    },
    {
      level: "PRIMAIRE" as const,
      served: servedByLevel.PRIMAIRE,
      wasteG: waste.PRIMAIRE,
    },
  ];
  const weighComplete = isServiceWeighComplete(weighNeeds);
  const missingWeighLabel = weighNeeds
    .filter((row) => row.served > 0 && row.wasteG == null)
    .map((row) => schoolLevelLabelFr(row.level))
    .join(" et ");

  function goToWeigh() {
    setOpen(false);
    if (typeof document === "undefined") return;
    const el = document.getElementById("poids-dechets");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.dispatchEvent(new Event("cantine360-open-waste"));
      return;
    }
    if (serviceId) router.push(`/service/${serviceId}#poids-dechets`);
  }

  async function closeService() {
    setConfirming(true);
    try {
      await flushMetricsQueue();
    } finally {
      setOpen(false);
      setFicheOpen(false);
      setConfirming(false);
      rememberActiveServiceId(null);
      router.push("/service");
    }
  }

  function onFinDeService() {
    if (!weighComplete) {
      goToWeigh();
      if (!banner) setOpen(true);
      return;
    }
    if (showFiche) {
      setFicheOpen(true);
      return;
    }
    setOpen(true);
  }

  return (
    <>
      {banner ? (
        <div className={cn("flex w-full max-w-2xl flex-col items-center", className)}>
          <div className="flex w-fit max-w-full flex-col gap-3 rounded-[28px] bg-[#0d3b2e] px-4 py-3.5 shadow-[0_12px_32px_rgba(13,59,46,0.28)] transition-transform duration-200 ease-out hover:z-10 hover:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:scale-100 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#3ddc84] text-[#0d3b2e]"
                aria-hidden
              >
                <Check className="h-5 w-5" strokeWidth={3} />
              </span>
              <div className="min-w-0">
                <p className="text-base font-extrabold leading-tight text-white">
                  Service terminé ?
                </p>
                <p className="mt-0.5 text-sm leading-snug text-white/80">
                  La pesée clôture le service, puis retour au choix de la date.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onFinDeService}
              className="w-fit shrink-0 rounded-2xl bg-[#00c46a] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition duration-200 hover:scale-105 hover:bg-[#00b05f] active:scale-[0.98] active:bg-[#009e55] motion-reduce:hover:scale-100"
            >
              Fin de service
            </button>
          </div>
          {showFiche && ficheOpen ? (
            <div ref={ficheRef} className="w-full pt-4">
              <ServiceEndFicheCard
                servedMaternelle={servedByLevel.MATERNELLE}
                servedPrimaire={servedByLevel.PRIMAIRE}
                wasteMaternelleG={waste.MATERNELLE ?? 0}
                wastePrimaireG={waste.PRIMAIRE ?? 0}
                confirming={confirming}
                bilanTips={bilanTips}
                tomorrowOrder={tomorrowOrder}
                onConfirm={() => void closeService()}
              />
            </div>
          ) : null}
        </div>
      ) : capsule ? (
        <>
          <button
            type="button"
            className={cn(
              "group hidden items-stretch overflow-hidden rounded-full bg-red-600 hover:bg-red-700 sm:flex",
              className,
            )}
            onClick={onFinDeService}
          >
            <span className="flex items-center gap-1.5 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-white sm:px-5 sm:text-[11px]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Fin de service
            </span>
            <span className="flex w-11 items-center justify-center bg-[#d1f18d] transition-transform group-hover:scale-105 sm:w-12">
              <ArrowRight size={18} strokeWidth={2.5} className="text-black" />
            </span>
          </button>
          <button
            type="button"
            aria-label="Fin de service"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 sm:hidden"
            onClick={onFinDeService}
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#d1f18d]">
              <CheckCircle2 className="h-4 w-4 text-black" />
            </span>
          </button>
        </>
      ) : (
        <Button
          type="button"
          size={compact ? "sm" : "default"}
          className={cn(
            "rounded-xl border border-red-700 bg-red-600 font-semibold text-white shadow-sm hover:bg-red-700 active:bg-red-800",
            compact && "gap-2",
            className,
          )}
          onClick={onFinDeService}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className={cn(compact && "truncate text-xs sm:text-sm")}>
            Fin de service
          </span>
        </Button>
      )}

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {weighComplete ? "Terminer le service ?" : "Pesée obligatoire"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {weighComplete
                ? "Vous retournerez à l’écran Service cantine pour choisir une autre date ou un autre repas. Les compteurs et le menu déjà saisis restent enregistrés."
                : servedByLevel.MATERNELLE + servedByLevel.PRIMAIRE <= 0
                  ? "Saisissez d’abord les assiettes servies, puis le poids des déchets (maternelle et primaire). La pesée clôture le service."
                  : `Renseignez le poids des déchets${
                      missingWeighLabel ? ` (${missingWeighLabel})` : ""
                    } avant de clôturer. Un service sans pesée n’entre pas dans le suivi collectivité.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            {weighComplete ? (
              <AlertDialogAction
                onClick={(event) => {
                  event.preventDefault();
                  void closeService();
                }}
              >
                Terminer
              </AlertDialogAction>
            ) : (
              <AlertDialogAction
                onClick={(event) => {
                  event.preventDefault();
                  goToWeigh();
                }}
              >
                Aller à la pesée
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
