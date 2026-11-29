import { jsPDF } from "jspdf";
import type { MayorWasteSnapshot } from "@/lib/mayorWasteSnapshot";

export function downloadMayorWastePdf(
  snap: MayorWasteSnapshot,
  opts?: { establishmentLabel?: string },
) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const today = new Date().toLocaleDateString("fr-FR");
  const name = opts?.establishmentLabel?.trim() || "Établissement";

  doc.setFontSize(16);
  doc.text("Cantine360 — Vue collectivité", 14, 18);
  doc.setFontSize(11);
  doc.text(`${name} · ${snap.days} derniers jours · ${today}`, 14, 26);

  const vs =
    snap.vsTargetPct == null
      ? "Pas encore de g / 100"
      : snap.inTarget
        ? `${snap.vsTargetPct.toLocaleString("fr-FR")} % vs objectif (dans le plafond)`
        : `+${snap.vsTargetPct.toLocaleString("fr-FR")} % au-dessus de l’objectif`;

  const lines = [
    `Déchets : ${snap.wasteKg.toLocaleString("fr-FR")} kg`,
    `Coût denrée estimé : ${snap.euroEstimate.toLocaleString("fr-FR")} € (${snap.euroPerKg} € / kg)`,
    `Objectif : ${snap.targetGPer100} g / 100 assiettes`,
    `Résultat : ${
      snap.gramsPer100 != null
        ? `${Math.round(snap.gramsPer100)} g / 100`
        : "—"
    }`,
    `Écart : ${vs}`,
    `Services avec pesée : ${snap.servicesWithWaste}`,
  ];
  doc.setFontSize(12);
  let y = 40;
  for (const line of lines) {
    doc.text(line, 14, y);
    y += 10;
  }
  doc.setFontSize(9);
  doc.text(
    "Le coût est une estimation denrée (hors personnel). La pesée de fin de service alimente ces chiffres. Consigne cuisine : −15 % de grammage dès le lendemain si l’objectif g / 100 est dépassé.",
    14,
    y + 6,
    { maxWidth: 180 },
  );
  doc.save(`cantine360-vue-maire-${snap.days}j.pdf`);
}
