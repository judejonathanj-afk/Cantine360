import Link from "next/link";
import { Landmark, Scale, Target, ChefHat } from "lucide-react";
import { Reveal } from "./reveal";

const pillars = [
  {
    icon: Scale,
    title: "Pesée = fin de service",
    text: "Sans poids des déchets, le service ne se clôture pas. Les chiffres du maire viennent du terrain, pas d’une estimation.",
  },
  {
    icon: ChefHat,
    title: "Une consigne, pas un tableau",
    text: "Si le plat jette trop : −15 % de grammage dès le 1er service, surtout en maternelle, et proposer le RAB.",
  },
  {
    icon: Target,
    title: "Objectif 100 g / 100",
    text: "Plafond par défaut. La collectivité le resserre. Les outils cuisine restent là, avec ou sans tableau détaillé.",
  },
  {
    icon: Landmark,
    title: "Trois chiffres pour piloter",
    text: "Kg jetés, coût denrée estimé, écart à l’objectif. Export PDF. Pas un mode optionnel à activer le jour de la visite.",
  },
];

export function ParlementPitch() {
  return (
    <section id="parlement" className="mx-auto max-w-6xl px-5 py-16">
      <Reveal direction="left" className="max-w-3xl">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-grape/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.2em] text-grape">
          Collectivités · parlement
        </p>
        <h2 className="font-display text-3xl font-bold tracking-tight text-balance md:text-4xl">
          Ce qui se joue en cuisine, ce que le maire voit
        </h2>
        <p className="mt-3 text-lg text-muted-foreground text-pretty">
          Farm to Fork vise −50 % de gaspillage. Cantine360 ne promet pas ce
          chiffre : il donne un geste quotidien. Si la consigne est suivie,
          15 à 30 % de déchets en moins est un ordre de grandeur réaliste —
          mesuré, pas affiché.
        </p>
      </Reveal>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {pillars.map((p, i) => (
          <Reveal key={p.title} direction="up" delay={80 + i * 70}>
            <div className="h-full rounded-2xl border border-border bg-card/80 p-5 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <p.icon className="size-4 text-primary" aria-hidden />
                {p.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {p.text}
              </p>
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal direction="up" delay={400} className="mt-8">
        <Link
          href="/login"
          className="inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-sm"
        >
          Démo établissement
        </Link>
      </Reveal>
    </section>
  );
}
