import type { Metadata } from "next";
import { LandingPage } from "@/components/LandingPage";

export const metadata: Metadata = {
  title: "Cantine360 — Moins de gaspillage à la cantine scolaire",
  description:
    "Pesée en fin de service, consigne cuisine −15 %, trois chiffres pour la collectivité. Objectif 100 g de déchets pour 100 assiettes.",
};

/** Accueil public : toujours la landing, même si une session cookie est encore active. */
export default function Home() {
  return <LandingPage />;
}
