import type { PartnerBillingOption } from "./api";

/** Standard pricing (centavos). Partner is the entry tier; never call it free. */
export const PLAN_TIERS: {
  id: PartnerBillingOption;
  name: string;
  centavos: number;
  originalCentavos?: number;
  cadence: "month" | "one-time";
  locations: string;
  blurb: string;
}[] = [
  { id: "monthly", name: "Pro", centavos: 49_900, originalCentavos: 95_000, cadence: "month", locations: "per location", blurb: "All features, ₱499/month per location" },
  { id: "lifetime", name: "Lifetime", centavos: 1_800_000, cadence: "one-time", locations: "1–10 locations", blurb: "All features, paid once. Up to 10 locations." },
  { id: "lifetime_5plus", name: "Lifetime", centavos: 5_000_000, cadence: "one-time", locations: "20+ locations", blurb: "All features, paid once. 20 or more locations, with no limit." },
];

export const ONE_TIME_UNAVAILABLE_MESSAGE = "One-time plans are currently unavailable.";

/** New purchases are paused for one-time plans. Existing shops keep their plan. */
export function isPlanUnavailable(option: string | null | undefined): boolean {
  return option === "lifetime" || option === "lifetime_5plus";
}

export const tierFor = (id: PartnerBillingOption) => PLAN_TIERS.find((t) => t.id === id) ?? PLAN_TIERS[0];
export const tierLabel = (id: PartnerBillingOption) => {
  const t = tierFor(id);
  return t.cadence === "month" ? t.name : `${t.name} · ${t.locations}`;
};

/** Shop plan as shown to people: Partner, Pro or Lifetime ("paid" is the data id). */
export const planLabel = (plan: string, option?: PartnerBillingOption | null) =>
  plan === "partner" ? "Partner" : option && option !== "monthly" ? "Lifetime" : "Pro";

export function pesoFromCentavos(c: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 }).format(c / 100);
}
