import type { Metadata } from "next";
import { ChefHat } from "lucide-react";
import { AnimatedBackground } from "@/components/landing/animated-background";
import { SiteHeader } from "@/components/landing/site-header";
import { ParlementPitch } from "@/components/landing/parlement-pitch";
import { WhySection } from "@/components/landing/why-section";

export const metadata: Metadata = {
  title: "Cantine360 — Note collectivités",
  description:
    "Pesée obligatoire, consigne cuisine −15 %, trois chiffres pour le maire. Objectif 100 g / 100 assiettes.",
};

export default function ParlementPage() {
  return (
    <div className="landing-root relative min-h-full font-[family-name:var(--font-nunito)]">
      <AnimatedBackground />
      <SiteHeader />
      <main className="relative">
        <ParlementPitch />
        <WhySection />
      </main>
      <footer className="relative mx-auto flex max-w-6xl flex-col items-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
        <span className="flex items-center gap-2 font-display text-lg font-bold text-foreground">
          <ChefHat className="size-5 text-primary" /> Cantine360
        </span>
        <p>Note courte pour élus et commissions restauration.</p>
      </footer>
    </div>
  );
}
