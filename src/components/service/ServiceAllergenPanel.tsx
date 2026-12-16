"use client";

import type {
  GroupAllergenSummary,
  ServiceAllergenSummary,
} from "@/server/serviceAllergenSummary";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { ServiceInsightCard } from "@/components/service/ServiceInsightCard";
import { formatStudentKitchenName } from "@/lib/studentDisplayName";
import { cn } from "@/lib/utils";

export function ServiceAllergenOverview({
  summary,
  className,
}: {
  summary: ServiceAllergenSummary;
  className?: string;
}) {
  if (summary.groups.every((g) => g.studentsTotal === 0)) {
    return (
      <ServiceInsightCard
        tone="amber"
        icon={AlertTriangle}
        title="Allergènes — menu du jour"
        subtitle="Aucun élève enregistré"
        className={className}
        compact
      >
        L’admin peut importer la liste (Admin → Élèves & allergènes).
      </ServiceInsightCard>
    );
  }

  const topDish = summary.dishes.find((d) => d.affectedStudents > 0);

  return (
    <ServiceInsightCard
      tone="amber"
      icon={AlertTriangle}
      title="Allergènes — menu du jour"
      subtitle={
        !summary.hasMenu
          ? "Menu non renseigné"
          : `${summary.menuAllergensCount} allergène${summary.menuAllergensCount > 1 ? "s" : ""} sur les plats`
      }
      metric={
        summary.hasMenu ? (
          <>
            {summary.totalAffectedStudents}
            <span className="ml-1 text-lg font-semibold">élève{summary.totalAffectedStudents > 1 ? "s" : ""}</span>
          </>
        ) : (
          "—"
        )
      }
      className={cn(className)}
      compact
    >
      {!summary.hasMenu ? (
        <p>Complétez le menu pour voir les élèves concernés.</p>
      ) : topDish ? (
        <p>
          <strong className="font-semibold">{topDish.label}</strong> — {topDish.affectedStudents}{" "}
          élève{topDish.affectedStudents > 1 ? "s" : ""}
          {summary.dishes.filter((d) => d.affectedStudents > 0).length > 1
            ? ` (+${summary.dishes.filter((d) => d.affectedStudents > 0).length - 1} plat${summary.dishes.filter((d) => d.affectedStudents > 0).length > 2 ? "s" : ""})`
            : null}
        </p>
      ) : (
        <p>Aucun élève concerné par le menu actuel.</p>
      )}
    </ServiceInsightCard>
  );
}

const ALLERGEN_LIST_MAX_PX = 88;

function AllergenDetailList({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      setOverflows(el.scrollHeight > ALLERGEN_LIST_MAX_PX);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children]);

  return (
    <ul
      ref={ref}
      className={cn(
        "mt-1 space-y-1",
        overflows
          ? "max-h-[5.5rem] overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-400 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-zinc-200"
          : "overflow-visible",
      )}
    >
      {children}
    </ul>
  );
}

export function GroupAllergenBadge({
  groupSummary,
  hasMenu,
}: {
  groupSummary: GroupAllergenSummary | undefined;
  hasMenu: boolean;
}) {
  if (!groupSummary) return null;

  const { students } = groupSummary;

  const detailRows = students.filter(
    (student) =>
      student.allergens.length > 0 ||
      student.noPork ||
      student.vegetarian ||
      student.affectedByMenu ||
      student.dietAffectedByMenu,
  );

  if (detailRows.length === 0) {
    return null;
  }

  const allergyCount = detailRows.filter((student) => student.allergens.length > 0).length;
  const menuCount = detailRows.filter(
    (student) =>
      student.affectedByMenu ||
      student.dietAffectedByMenu ||
      student.affectedDishes.length > 0 ||
      student.dietDishes.length > 0,
  ).length;
  const noPorkCount = detailRows.filter((student) => student.noPork).length;
  const vegetarianCount = detailRows.filter((student) => student.vegetarian).length;

  const summaryParts: ReactNode[] = [
    `${detailRows.length} élève${detailRows.length > 1 ? "s" : ""} concerné${detailRows.length > 1 ? "s" : ""}`,
  ];
  if (allergyCount > 0) {
    summaryParts.push(`${allergyCount} allergie${allergyCount > 1 ? "s" : ""}`);
  }
  if (hasMenu && menuCount > 0) {
    summaryParts.push(
      `${menuCount} concerné${menuCount > 1 ? "s" : ""} par le menu`,
    );
  }
  if (noPorkCount > 0) {
    summaryParts.push(
      <>
        {noPorkCount}{" "}
        <span className="text-yellow-500">sans porc</span>
      </>,
    );
  }
  if (vegetarianCount > 0) {
    summaryParts.push(
      <>
        {vegetarianCount}{" "}
        <span className="text-green-600">
          végétarien{vegetarianCount > 1 ? "s" : ""}
        </span>
      </>,
    );
  }

  return (
    <div className="mt-1.5">
      <p className="mb-1 flex items-center gap-1.5 text-left text-sm font-extrabold uppercase tracking-wide text-zinc-950">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden />
        Allergies
      </p>
      <div className="rounded-xl border border-[#C8E86A] bg-white px-2.5 py-2 shadow-sm">
      <p className="text-xs font-bold leading-snug text-zinc-950 sm:text-sm">
        {summaryParts.map((part, index) => (
          <span key={index}>
            {index > 0 ? " · " : null}
            {part}
          </span>
        ))}
      </p>
      {detailRows.length > 0 ? (
        <AllergenDetailList>
          {detailRows.map((student) => {
            const lines: { key: string; content: ReactNode }[] = [];
            if (student.allergens.length > 0) {
              const note = student.allergenNotes?.trim();
              lines.push({
                key: "allergens",
                content: note
                  ? `${student.allergens.join(", ")} — ${note}.`
                  : `à ne pas servir : ${student.allergens.join(", ")}.`,
              });
            }
            if (student.noPork) {
              lines.push({
                key: "no-pork",
                content: <span className="text-yellow-500">sans porc</span>,
              });
            }
            if (student.vegetarian) {
              lines.push({
                key: "vegetarian",
                content: <span className="text-green-600">végétarien</span>,
              });
            }
            const dishes = [
              ...new Set([...student.affectedDishes, ...student.dietDishes]),
            ];
            if (dishes.length > 0) {
              lines.push({
                key: "dishes",
                content: dishes.join(", "),
              });
            }
            return (
              <li
                key={student.id}
                className="rounded-lg border border-[#C8E86A] bg-[#DFF59A] px-2 py-1 text-xs leading-snug text-zinc-800 sm:text-sm"
              >
                <p className="truncate">
                  <span className="mr-1.5 inline-flex rounded-full bg-black px-2 py-0.5 text-xs font-extrabold text-white sm:text-sm">
                    {formatStudentKitchenName(student.firstName, student.lastName)}
                  </span>
                  {lines.map((line, index) => (
                    <span key={line.key} className="font-semibold text-zinc-950">
                      {index > 0 ? " · " : null}
                      {line.content}
                    </span>
                  ))}
                </p>
              </li>
            );
          })}
        </AllergenDetailList>
      ) : null}
      </div>
    </div>
  );
}
