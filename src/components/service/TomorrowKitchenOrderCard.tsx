import { ChefHat } from "lucide-react";
import type { TomorrowKitchenOrder } from "@/lib/tomorrowKitchenOrder";
import { cn } from "@/lib/utils";

export function TomorrowKitchenOrderCard({
  order,
  className,
  hideKicker = false,
}: {
  order: TomorrowKitchenOrder;
  className?: string;
  hideKicker?: boolean;
}) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-[1.5rem] px-4 py-4 sm:px-5",
        order.tone === "watch" && "bg-amber-50 ring-1 ring-amber-200",
        order.tone === "ok" && "bg-emerald-50 ring-1 ring-emerald-200",
        order.tone === "info" && "bg-sky-50 ring-1 ring-sky-200",
        className,
      )}
    >
      {hideKicker ? (
        <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-zinc-600">
          <ChefHat className="size-4" aria-hidden />
          Plat du service
        </p>
      ) : (
        <p className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-zinc-600">
          <ChefHat className="size-4" aria-hidden />
          {order.kicker}
        </p>
      )}
      <p className="mt-1.5 font-display text-xl font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-2xl">
        {order.headline}
      </p>
      <p className="mt-2 text-base font-semibold leading-snug text-zinc-800 sm:text-lg">
        {order.action}
      </p>
    </div>
  );
}
