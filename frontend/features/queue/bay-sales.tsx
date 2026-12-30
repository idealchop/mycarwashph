"use client";
import { useEffect, useMemo, useState } from "react";
import { isRiverSource, RiverCustomerBadge } from "@/components/common/river-customer-badge";
import { api, type Bay, type BayStaffMember, type Sale } from "@/lib/api";
import { peso } from "@/lib/format";

type RangeKey = "today" | "7d" | "30d" | "month";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "month", label: "Month" },
];

function rangeBounds(range: RangeKey): { from: string; to: string } {
  const now = new Date();
  // Manila is UTC+8 year-round
  const phtMs = now.getTime() + 8 * 60 * 60 * 1000;
  const pht = new Date(phtMs);
  const startOfTodayPht = Date.UTC(pht.getUTCFullYear(), pht.getUTCMonth(), pht.getUTCDate()) - 8 * 60 * 60 * 1000;
  let fromMs = startOfTodayPht;
  if (range === "7d") fromMs = startOfTodayPht - 6 * 86_400_000;
  else if (range === "30d") fromMs = startOfTodayPht - 29 * 86_400_000;
  else if (range === "month") fromMs = Date.UTC(pht.getUTCFullYear(), pht.getUTCMonth(), 1) - 8 * 60 * 60 * 1000;
  const toMs = startOfTodayPht + 86_400_000;
  return { from: new Date(fromMs).toISOString(), to: new Date(toMs).toISOString() };
}

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function BaySales({ shopId, bay, staff }: { shopId: string; bay: Bay; staff?: BayStaffMember }) {
  const [range, setRange] = useState<RangeKey>("7d");
  const [rows, setRows] = useState<Sale[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!staff) return;
    let alive = true;
    const { from, to } = rangeBounds(range);
    const qs = new URLSearchParams({ from, to, bayId: bay.id, staffId: staff.id, limit: "200" });
    api<{ data: Sale[] }>(`/businesses/${shopId}/sales?${qs.toString()}`)
      .then((r) => { if (alive) { setError(""); setRows(r.data); } })
      .catch((e: Error) => { if (alive) { setError(e.message); setRows([]); } });
    return () => { alive = false; };
  }, [shopId, bay.id, staff, range]);

  const total = useMemo(() => (rows ?? []).reduce((sum, s) => sum + (s.amountCentavos || 0), 0), [rows]);

  if (!staff) {
    return (
      <div className="rounded-[18px] border border-[#E7E5E1] bg-[#FAFAF9] px-5 py-8 text-center">
        <b className="block text-[15px] font-bold text-ink">No staff assigned</b>
        <p className="mt-1 text-[13.5px] font-medium text-muted">Assign a staff member to this bay in Settings to see their sales history here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sales range">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={range === r.key}
            onClick={() => setRange(r.key)}
            className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${range === r.key ? "bg-ink text-white" : "border border-[#E7E5E1] bg-white text-[#57534E] hover:bg-[#FAFAF9]"}`}
          >
            {r.label}
          </button>
        ))}
      </div>

      <section aria-label="Sales summary" className="grid grid-cols-2 gap-3 rounded-[18px] border border-[#E7E5E1] bg-[#FAFAF9] p-4">
        <div>
          <p className="text-[12px] font-semibold text-muted">Total sales</p>
          <b className="mt-0.5 block text-[22px] font-extrabold tabular-nums tracking-[-0.02em] text-ink">{peso(total) || "₱0"}</b>
        </div>
        <div>
          <p className="text-[12px] font-semibold text-muted">Cars washed</p>
          <b className="mt-0.5 block text-[22px] font-extrabold tabular-nums tracking-[-0.02em] text-ink">{rows ? rows.length : "—"}</b>
        </div>
      </section>

      {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}

      {rows === null ? (
        <p className="py-6 text-center text-[13.5px] font-semibold text-muted">Loading sales…</p>
      ) : rows.length === 0 ? (
        <p className="rounded-[18px] border border-[#E7E5E1] bg-white px-4 py-7 text-center text-[13.5px] font-semibold text-muted">
          No finished washes in this range.
        </p>
      ) : (
        <ul aria-label="Sales history" className="divide-y divide-[#F0EFEA] rounded-[18px] border border-[#E7E5E1] bg-white">
          {rows.map((s) => {
            const river = Boolean(s.isRiverCustomer || isRiverSource(s.customerSource));
            return (
            <li key={s.id} data-river-app={river ? "true" : undefined} className={`flex items-center justify-between gap-3 px-4 py-3 ${river ? "bg-slate-100" : ""}`}>
              <div className="flex min-w-0 items-center gap-2.5">
                {river ? <RiverCustomerBadge size="xs" /> : null}
                <div className="min-w-0">
                  <b className="block truncate text-[14px] font-semibold text-ink">{s.customerName || "Walk-in"}</b>
                  <span className="block text-[12px] font-medium text-muted">
                    {s.method.toUpperCase()} · {when(s.paidAt)}
                  </span>
                </div>
              </div>
              <b className="flex-none text-[14.5px] font-bold tabular-nums text-ink">{peso(s.amountCentavos) || "₱0"}</b>
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
