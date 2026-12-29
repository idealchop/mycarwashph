"use client";
import { Button, Input } from "@river-apps/ui";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageBack } from "@/components/shop/page-back";
import { LoadingBlock } from "@/components/shop/page";
import { api, type BillingPaymentMethod, type BusinessBilling, type MeResponse, type PartnerBillingOption } from "@/lib/api";
import { isPlanUnavailable, ONE_TIME_UNAVAILABLE_MESSAGE, pesoFromCentavos, PLAN_TIERS, planLabel, tierFor, tierLabel } from "@/lib/pricing";
import { useShop } from "@/lib/shop-context";
import { useLoad } from "@/lib/use-load";

type Shop = MeResponse["businesses"][number];
type PlanCardId = "partner" | PartnerBillingOption;

const DISPLAY: Record<PlanCardId, { eyebrow: string; summary: string; cadence: string; features: string[] }> = {
  partner: {
    eyebrow: "Starter",
    summary: "Everything you need to start taking River Mobile bookings.",
    cadence: "for 1 location",
    features: [
      "River Mobile App bookings & Scan to verify",
      "10 walk-ins per day (Manila time)",
      "Bay board & service menu",
      "1 shop location",
    ],
  },
  monthly: {
    eyebrow: "Most popular",
    summary: "Full shop management for busy car wash teams.",
    cadence: "/ month per location",
    features: [
      "Unlimited walk-ins & River Mobile bookings",
      "Shop QR booking page & staff links",
      "Wash bays, staff photos & per-bay sales",
      "Weekly sales, expenses & E-wallet access",
    ],
  },
  lifetime: {
    eyebrow: "One-time",
    summary: "Pay once for up to 10 car wash locations.",
    cadence: "one-time",
    features: [
      "Every Pro feature included",
      "Up to 10 shop locations",
      "Unlimited walk-ins & staff links",
      "One-time payment, no monthly renewal",
    ],
  },
  lifetime_5plus: {
    eyebrow: "Enterprise",
    summary: "Pay once for 20 or more locations with no cap.",
    cadence: "one-time",
    features: [
      "Every Pro feature included",
      "20+ locations with no upper limit",
      "Unlimited walk-ins & staff links",
      "One-time payment, no monthly renewal",
    ],
  },
};

export default function BillingPage() {
  const { shop, loading } = useShop();
  return (
    <div className="mx-auto w-full max-w-[402px] px-4 pb-12 pt-4 sm:max-w-[640px] lg:max-w-[960px] lg:px-[30px] lg:pt-6">
      <header className="mb-6 flex items-center gap-1 border-b border-line pb-4">
        <PageBack fallback="/account" />
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em]">Plan &amp; billing</h1>
          <p className="mt-1 text-[14px] font-medium text-muted">Partner is where every shop starts. Pro adds every feature.</p>
        </div>
      </header>

      {loading ? <LoadingBlock /> : shop ? <Billing shop={shop} /> : <PublicTiers />}
    </div>
  );
}

function Billing({ shop }: { shop: Shop }) {
  const { reload: reloadMe } = useShop();
  const { data, reload } = useLoad(
    () => api<{ data: { billing: BusinessBilling | null } }>(`/businesses/${shop.id}/billing`).then((r) => r.data),
    `billing-${shop.id}`,
  );
  const [payMethod, setPayMethod] = useState<BillingPaymentMethod>("gcash");
  const [payRef, setPayRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const billing = data?.billing ?? shop.billing ?? null;

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg(label);
      reload();
      reloadMe();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function selectOption(option: PartnerBillingOption) {
    if (isPlanUnavailable(option)) {
      setMsg(ONE_TIME_UNAVAILABLE_MESSAGE);
      return;
    }
    await run(`Selected ${tierLabel(option)}.`, async () => {
      await api(`/businesses/${shop.id}/billing/select`, { method: "POST", body: { partnerOption: option } });
    });
  }

  async function confirmPay() {
    await run("Payment recorded, pending River Apps confirmation.", async () => {
      await api(`/businesses/${shop.id}/billing/confirm-payment`, {
        method: "POST",
        body: { method: payMethod, paymentRef: payRef.trim() || null },
      });
      setPayRef("");
    });
  }

  if (!data) return <LoadingBlock />;
  const current: PlanCardId = shop.plan === "partner" ? "partner" : (billing?.partnerOption ?? "monthly");
  const owner = shop.role === "owner";

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-[#E7E5E1] bg-white px-4 py-3 text-[13.5px] font-semibold text-[#57534E]">
        <span>
          You’re on <b className="text-ink">{planLabel(shop.plan, billing?.partnerOption)}</b>
          {shop.planStatus ? ` · ${shop.planStatus}` : ""}
        </span>
        {billing?.lastPayment ? (
          <span className="text-[12.5px] text-muted">
            Last payment: {pesoFromCentavos(billing.lastPayment.amountCentavos)} via {billing.lastPayment.method}
            {billing.status ? ` · ${billing.status}` : ""}
          </span>
        ) : null}
      </div>

      {msg ? <p role="status" className="mb-4 rounded-[14px] bg-[#F4F4F2] px-4 py-2.5 text-[13.5px] font-semibold text-ink">{msg}</p> : null}

      <PlanGrid
        current={current}
        chosen={shop.plan === "partner" ? (billing?.partnerOption ?? null) : null}
        disabled={busy || !owner}
        onPick={shop.plan === "partner" ? (id) => void selectOption(id) : undefined}
      />

      {shop.plan === "partner" && owner && billing?.partnerOption && !isPlanUnavailable(billing.partnerOption) ? (
        <section className="mt-6 rounded-[22px] border border-[#E7E5E1] bg-white p-5 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04)] sm:p-6">
          <b className="block text-[17px] font-extrabold text-ink">Record a payment</b>
          <p className="mt-1 text-[13.5px] font-medium text-muted">
            Pay via GCash, Maya, or bank transfer, then enter the reference. Amount due:{" "}
            <b className="text-ink">{pesoFromCentavos(tierFor(billing.partnerOption).centavos)} for {tierLabel(billing.partnerOption)}</b>.
            Status becomes <b className="text-ink">pending</b> until River Apps confirms.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-ink">Method</span>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as BillingPaymentMethod)}
                className="h-11 rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 text-[15px] font-semibold text-ink"
              >
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="bank">Bank transfer</option>
                <option value="other">Other</option>
              </select>
            </label>
            <Input label="Payment reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Ref / receipt #" />
            <Button disabled={busy} onClick={() => void confirmPay()} fullWidth>Confirm paid</Button>
          </div>
        </section>
      ) : null}
    </>
  );
}

function PlanGrid({
  current,
  chosen,
  disabled,
  onPick,
}: {
  current: PlanCardId | null;
  chosen: PartnerBillingOption | null;
  disabled?: boolean;
  onPick?: (id: PartnerBillingOption) => void;
}) {
  const cards: { id: PlanCardId; title: string; price?: string; was?: string }[] = [
    { id: "partner", title: "Partner" },
    ...PLAN_TIERS.map((t) => ({
      id: t.id as PlanCardId,
      title: t.cadence === "month" ? t.name : `${t.name} · ${t.locations}`,
      price: pesoFromCentavos(t.centavos),
      was: t.originalCentavos && t.originalCentavos > t.centavos ? pesoFromCentavos(t.originalCentavos) : undefined,
    })),
  ];

  return (
    <ul aria-label="Plans" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
      {cards.map((c) => {
        const on = current === c.id;
        const unavailable = !on && isPlanUnavailable(c.id);
        const d = DISPLAY[c.id];
        const isChosen = c.id !== "partner" && chosen === c.id;

        return (
          <li
            key={c.id}
            aria-current={on ? "true" : undefined}
            className={
              "flex h-full min-w-0 flex-col rounded-[22px] border bg-white p-5 text-ink transition-[border-color,box-shadow] duration-200 sm:p-6 " +
              (on
                ? "border-[#059669] shadow-[0_1px_2px_rgba(6,78,59,0.08),0_0_0_4px_rgba(16,185,129,0.10),0_12px_28px_-12px_rgba(5,150,105,0.32),0_28px_48px_-28px_rgba(5,150,105,0.30)]"
                : unavailable
                  ? "!border-[#E7E5E1] !bg-[#F7F7F6] !text-[#787570] shadow-none [&_b]:text-[#787570] [&_li]:opacity-75"
                  : "border-[#E7E5E1] shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.12),0_24px_40px_-24px_rgba(28,25,23,0.12)]")
            }
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-[19px] font-extrabold tracking-[-0.02em]">{c.title}</h2>
              {on ? (
                <span className="inline-flex flex-none items-center gap-1.5 rounded-full border border-[#CDEBD9] bg-[#F0FBF5] px-2.5 py-0.5 text-[11.5px] font-bold text-[#047857]">
                  <span className="size-1.5 rounded-full bg-[#059669]" aria-hidden /> Current plan
                </span>
              ) : unavailable ? (
                <span className="inline-flex flex-none items-center rounded-full border border-[#E7E5E1] bg-[#EFEEEB] px-2.5 py-0.5 text-[11.5px] font-bold text-[#787570]">
                  Unavailable
                </span>
              ) : (
                <span className="inline-flex flex-none items-center rounded-full border border-[#E7E5E1] bg-[#FAFAF9] px-2.5 py-0.5 text-[11.5px] font-bold text-[#57534E]">
                  {d.eyebrow}
                </span>
              )}
            </div>

            <p className="mt-1.5 text-[13.5px] font-medium text-muted">{d.summary}</p>

            <div className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {c.id === "partner" ? (
                <>
                  <b className="text-[28px] font-extrabold tracking-[-0.03em]">Entry plan</b>
                  <span className="text-[13.5px] font-semibold text-muted">{d.cadence}</span>
                </>
              ) : (
                <>
                  <b className="text-[32px] font-extrabold tabular-nums tracking-[-0.03em]">{c.price}</b>
                  <span className="text-[13.5px] font-semibold text-muted">{d.cadence}</span>
                  {c.was ? <s className="text-[14px] font-semibold text-muted/70" aria-label={`Was ${c.was}`}>{c.was}</s> : null}
                </>
              )}
            </div>

            <ul className="mt-5 space-y-2.5 border-t border-[#F0EFEA] pt-4 text-[13.5px] font-medium" aria-label={`${c.title} includes`}>
              {d.features.map((f) => (
                <li key={f} className="flex items-start gap-2.5">
                  <span className={`mt-0.5 inline-flex size-4 flex-none items-center justify-center rounded-full ${unavailable ? "bg-[#E7E5E1] text-[#787570]" : "bg-[#F0FBF5] text-[#059669]"}`} aria-hidden>
                    <Check size={11} strokeWidth={2.5} />
                  </span>
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-6">
              {on ? (
                <Button fullWidth variant="secondary" leadingIcon={<Check size={16} />} disabled>
                  Current plan
                </Button>
              ) : unavailable ? (
                <Button fullWidth variant="secondary" disabled>
                  Unavailable
                </Button>
              ) : c.id !== "partner" && onPick ? (
                <Button
                  fullWidth
                  data-auth="action"
                  variant={isChosen ? "secondary" : "primary"}
                  leadingIcon={isChosen ? <Check size={16} /> : undefined}
                  disabled={disabled}
                  onClick={() => onPick(c.id as PartnerBillingOption)}
                >
                  {isChosen ? "Chosen · record payment below" : `Get ${c.title}`}
                </Button>
              ) : (
                <p className="py-2 text-center text-[13px] font-semibold text-muted">Entry plan for every shop</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PublicTiers() {
  const router = useRouter();
  return (
    <section>
      <p className="mb-5 text-[14px] font-semibold text-muted">
        Every shop starts on <b className="text-ink">Partner</b>. Set up your shop to upgrade to Pro.
      </p>
      <PlanGrid current={null} chosen={null} onPick={() => router.push("/settings/edit")} />
    </section>
  );
}
