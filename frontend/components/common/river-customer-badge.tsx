"use client";

import { cn } from "@river-apps/ui";
import { RiverSmile } from "@/components/brand";

const RIVER_SOURCES = new Set(["river_mobile", "river", "river_mobile_api", "river-mobile"]);

/** True ONLY for explicit River Mobile App sources; never infer from online/QR channel alone. */
export function isRiverSource(source?: string | null): boolean {
  return Boolean(source && RIVER_SOURCES.has(source));
}

/** Exact Smart Refill card highlight for River App customers. */
export const RIVER_CUSTOMER_CARD_CLASS =
  "border-slate-800 bg-slate-100 shadow-[0_8px_24px_rgba(15,23,42,0.08)]";

const SIZE_CLASS = {
  xs: "h-7 w-7",
  sm: "h-10 w-10",
  md: "h-12 w-12",
} as const;

const MARK_WIDTH = {
  xs: 18,
  sm: 26,
  md: 32,
} as const;

/** River smile mark in a dark charcoal avatar — shown for River App customers only. */
export function RiverCustomerBadge({
  className,
  size = "sm",
  shape = "circle",
}: {
  className?: string;
  size?: keyof typeof SIZE_CLASS;
  shape?: "circle" | "rounded";
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-slate-900",
        shape === "rounded" ? "rounded-xl" : "rounded-full",
        SIZE_CLASS[size],
        className,
      )}
      aria-label="River App customer"
      title="River App customer"
      data-testid="river-customer-badge"
    >
      <RiverSmile color="#fff" width={MARK_WIDTH[size]} />
    </span>
  );
}
