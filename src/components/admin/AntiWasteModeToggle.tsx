"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Target } from "lucide-react";
import { cn } from "@/lib/utils";

const TARGET_MAX = 5000;

export function AntiWasteModeToggle({
  initialEnabled,
  initialTargetGPer100,
  schemaReady = true,
  compact = false,
  embedded = false,
  inline = false,
}: {
  initialEnabled: boolean;
  initialTargetGPer100: number | null;
  schemaReady?: boolean;
  /** Sans carte externe (déjà dans la grille hero). */
  compact?: boolean;
  /** Dans une fenêtre overlay : pas de cadre jaune. */
  embedded?: boolean;
  /** Pastille + interrupteur sous le bandeau. */
  inline?: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [target, setTarget] = useState(
    initialTargetGPer100 != null ? String(initialTargetGPer100) : "",
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const savingRef = useRef(false);
  const pendingServerEnabled = useRef<boolean | null>(null);

  useEffect(() => {
    if (
      pendingServerEnabled.current != null &&
      initialEnabled !== pendingServerEnabled.current
    ) {
      return;
    }
    pendingServerEnabled.current = null;
    setEnabled(initialEnabled);
    setTarget(
      initialTargetGPer100 != null ? String(initialTargetGPer100) : "",
    );
  }, [initialEnabled, initialTargetGPer100]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#anti-waste") return;
    document.getElementById("anti-waste")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, []);

  async function save(nextEnabled: boolean) {
    if (savingRef.current || busy) return;
    if (!schemaReady) {
      setMsg(
        "Base non à jour — exécutez npm run prisma:deploy avant d’enregistrer l’objectif.",
      );
      return;
    }
    savingRef.current = true;
    setBusy(true);
    setMsg(null);
    const trimmed = target.trim().replace(",", ".");
    const parsedTarget = trimmed === "" ? null : Number(trimmed);
    if (
      parsedTarget != null &&
      (!Number.isFinite(parsedTarget) ||
        parsedTarget < 0 ||
        parsedTarget > TARGET_MAX)
    ) {
      setMsg(`Objectif : nombre entre 0 et ${TARGET_MAX} (ex. 80).`);
      savingRef.current = false;
      setBusy(false);
      return;
    }
    try {
      const res = await fetch("/api/establishment/anti-waste", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          antiWasteModeEnabled: nextEnabled,
          antiWasteTargetGPer100: parsedTarget,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        antiWasteModeEnabled?: boolean;
        antiWasteTargetGPer100?: number | null;
      };
      if (!res.ok) {
        setMsg(data.error ?? "Enregistrement impossible.");
        return;
      }
      const confirmedEnabled =
        typeof data.antiWasteModeEnabled === "boolean"
          ? data.antiWasteModeEnabled
          : nextEnabled;
      pendingServerEnabled.current = confirmedEnabled;
      setEnabled(confirmedEnabled);
      if (data.antiWasteTargetGPer100 !== undefined) {
        setTarget(
          data.antiWasteTargetGPer100 != null
            ? String(data.antiWasteTargetGPer100)
            : "",
        );
      }
      setMsg(
        confirmedEnabled
          ? "Objectif collectivité actif pour cet établissement."
          : "Tableau de bord détaillé en pause — pesée et consigne cuisine restent en place.",
      );
      router.refresh();
    } catch {
      setMsg("Réseau indisponible.");
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }

  const switchBtn = (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label="Objectif antigaspillage collectivité"
      disabled={busy || !schemaReady}
      onClick={() => void save(!enabled)}
      className={cn(
        "relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60",
        enabled ? "bg-primary" : "bg-zinc-900/25",
      )}
    >
      <span
        className={cn(
          "absolute top-1 size-5 rounded-full bg-white shadow-sm transition-all",
          enabled ? "left-6" : "left-1",
        )}
      />
    </button>
  );

  if (inline) {
    return (
      <div
        id="anti-waste-mode"
        className="flex flex-wrap items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_10px_28px_-18px_rgba(13,59,46,0.28)] ring-1 ring-emerald-100/80"
      >
        <p
          className={cn(
            "inline-flex rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white",
            enabled ? "bg-emerald-600" : "bg-zinc-600",
          )}
        >
          {enabled ? "Objectif actif" : "Objectif en pause"}
        </p>
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-zinc-800">
          {enabled
            ? "Plafond g / 100 suivi pour la collectivité. La cuisine pèse et reçoit une consigne dans tous les cas."
            : "Le tableau détaillé est en pause. Pesée, consigne −15 % et g / 100 restent disponibles en cuisine."}
        </p>
        {switchBtn}
      </div>
    );
  }

  const body = (
    <>
      {!schemaReady ? (
        <p className="rounded-xl border border-amber-300/50 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950">
          Colonnes Anti-gaspillage absentes — déployez{" "}
          <code className="rounded bg-amber-100 px-1">npm run prisma:deploy</code>
          .
        </p>
      ) : null}

      <div className="flex flex-col items-start gap-4 rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-950">
        <div>
          <p
            className={cn(
              "inline-flex rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white",
              enabled ? "bg-emerald-600" : "bg-zinc-600",
            )}
          >
            {enabled ? "Objectif actif" : "Objectif en pause"}
          </p>
          <p className="mt-1 text-base font-medium leading-snug text-zinc-950">
            {enabled
              ? "Plafond g / 100 suivi pour la collectivité. La cuisine pèse et reçoit une consigne dans tous les cas."
              : "Le tableau détaillé est en pause. Pesée, consigne −15 % et g / 100 restent disponibles en cuisine."}
          </p>
          <p className="mt-1 text-sm font-semibold text-zinc-950">
            Réglage indépendant : n’affecte pas les autres établissements.
          </p>
        </div>
        {switchBtn}
      </div>

      {msg ? (
        <p
          className={cn(
            "text-sm",
            msg.includes("impossible") ||
              msg.includes("valide") ||
              msg.includes("Réseau") ||
              msg.includes("Base") ||
              msg.includes("colonnes") ||
              msg.includes("introuvable") ||
              msg.includes("Déployez") ||
              msg.includes("prisma") ||
              msg.includes("administrateur") ||
              msg.includes("Session administrateur") ||
              msg.includes("cuisine")
              ? "text-rose-700"
              : "text-emerald-800",
          )}
        >
          {msg}
        </p>
      ) : null}

      <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-950">
          <div className="flex items-center gap-2">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">
              <Target className="size-3.5" aria-hidden />
              Objectif à ne pas dépasser
            </p>
          </div>
          <p className="mt-1 text-base font-medium leading-relaxed text-zinc-950">
            Grammes de déchets acceptés{" "}
            <span className="font-semibold text-zinc-950">
              pour 100 assiettes servies
            </span>
            . Ex. <span className="font-semibold text-zinc-950">80</span> = pas
            plus de 0,8 kg jetés pour 100 repas.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-900/20 bg-white/70 px-3 py-2 focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/25">
              <input
                id="anti-waste-target"
                inputMode="decimal"
                value={target}
                disabled={busy || !schemaReady}
                onChange={(e) => setTarget(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    void save(enabled);
                  }
                }}
                placeholder="ex. 80"
                className="w-20 bg-transparent text-lg font-semibold text-zinc-950 outline-none placeholder:font-normal placeholder:text-zinc-500"
                aria-label="Objectif en grammes pour 100 assiettes"
              />
              <span className="text-base font-semibold text-zinc-950">g / 100</span>
            </div>
            <button
              type="button"
              disabled={busy || !schemaReady}
              onClick={() => void save(enabled)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60"
            >
              {busy ? "…" : "Enregistrer"}
              <ArrowRight className="size-4" aria-hidden />
            </button>
            {initialTargetGPer100 != null || target.trim() !== "" ? (
              <button
                type="button"
                disabled={busy || !schemaReady}
                onClick={() => {
                  setTarget("");
                  void (async () => {
                    if (savingRef.current || busy) return;
                    savingRef.current = true;
                    setBusy(true);
                    setMsg(null);
                    try {
                      const res = await fetch("/api/establishment/anti-waste", {
                        method: "PATCH",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({
                          antiWasteModeEnabled: enabled,
                          antiWasteTargetGPer100: null,
                        }),
                      });
                      const data = (await res.json().catch(() => ({}))) as {
                        error?: string;
                      };
                      if (!res.ok) {
                        setMsg(data.error ?? "Enregistrement impossible.");
                        return;
                      }
                      setTarget("");
                      setMsg("Objectif effacé.");
                      router.refresh();
                    } catch {
                      setMsg("Réseau indisponible.");
                    } finally {
                      savingRef.current = false;
                      setBusy(false);
                    }
                  })();
                }}
                className="text-base font-semibold text-zinc-950 underline-offset-4 hover:underline"
              >
                Effacer
              </button>
            ) : null}
          </div>
        </div>
    </>
  );

  if (embedded) {
    return (
      <div id="anti-waste" className="flex scroll-mt-8 flex-col gap-5">
        {body}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        id="anti-waste"
        className="flex scroll-mt-24 flex-col gap-5 rounded-2xl border border-[#e6d24a] bg-[#fbe961] p-5"
      >
        {body}
      </div>
    );
  }

  return (
    <div
      id="anti-waste"
      className="scroll-mt-24 rounded-2xl border border-[#e6d24a] bg-[#fbe961] p-5"
    >
      <div className="flex flex-col gap-5">{body}</div>
    </div>
  );
}
