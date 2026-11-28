"use client";

import { Fredoka } from "next/font/google";
import { groupCardColorForIndex } from "@/lib/groupCardColors";
import { cn } from "@/lib/utils";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["600", "700"],
});

/** Style « MENUS CANTINE » : une couleur par lettre, police enfantine */
const DEFAULT_TEXT = "MENU CANTINE & ALLERGÈNES";

export function MenusCantineColorTitle({
  text = DEFAULT_TEXT,
  className,
  tone = "color",
  as: Tag = "h1",
}: {
  text?: string;
  className?: string;
  tone?: "color" | "black";
  as?: "h1" | "span" | "p";
}) {
  let colorIndex = 0;
  const ink = "#09090b";

  return (
    <Tag
      className={cn(
        fredoka.className,
        "flex flex-wrap items-center justify-center gap-y-1 text-4xl font-bold uppercase leading-none tracking-wide md:text-5xl lg:text-6xl",
        className,
      )}
      aria-label={text}
    >
      {[...text].map((char, i) => {
        if (char === " ") {
          return <span key={`sp-${i}`} className="w-2 sm:w-3" aria-hidden />;
        }
        if (char === "&") {
          return (
            <span
              key={`amp-${i}`}
              style={{
                color:
                  tone === "black" ? ink : groupCardColorForIndex(colorIndex++),
              }}
              className="mx-0.5 inline-block"
            >
              &
            </span>
          );
        }
        if (char === "+") {
          const color =
            tone === "black" ? ink : groupCardColorForIndex(colorIndex++);
          return (
            <span
              key={`plus-${i}`}
              style={{ color }}
              className="inline-block -translate-y-[0.08em] pl-1 text-[1.35em] font-bold leading-none"
              aria-hidden
            >
              +
            </span>
          );
        }
        const color =
          tone === "black" ? ink : groupCardColorForIndex(colorIndex++);
        return (
          <span key={`${char}-${i}`} style={{ color }} className="inline-block leading-none">
            {char}
          </span>
        );
      })}
    </Tag>
  );
}
