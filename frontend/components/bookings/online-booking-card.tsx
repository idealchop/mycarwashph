"use client";
import { Button } from "@river-apps/ui";
import { Car, Check, CheckCircle2, Clock3, Sparkles } from "lucide-react";
import { isRiverSource, RIVER_CUSTOMER_CARD_CLASS, RiverCustomerBadge } from "@/components/common/river-customer-badge";
import { useState } from "react";
import { peso } from "@/lib/format";
import { acceptJob, declineJob, doneJob, type Job } from "@/lib/today";

export const ONLINE_BOOKING_GRID = "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4";

const SIZE_LABEL: Record<string, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  xl: "XL",
};

export function OnlineBookingCard({
  job,
  shopId,
  onChanged,
}: {
  job: Job;
  shopId?: string;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const requested = job.status === "requested";
  const river = isRiverSource(job.booking?.source);
  const rawSize = job.booking?.vehicleSize ?? job.queue?.vehicleSize ?? null;
  const sizeLabel = rawSize ? (SIZE_LABEL[rawSize] ?? rawSize) : null;

  async function run(fn: (id: string) => Promise<void>) {
    if (!shopId) return;
    setBusy(true);
    setNote("");
    try {
      await fn(shopId);
      onChanged();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      aria-label={`Booking for ${job.who}`}
      data-river-app={river ? "true" : undefined}
      className={`flex h-full min-w-0 flex-col rounded-[22px] border p-4 text-ink transition-[border-color,box-shadow] duration-150 sm:p-5 ${river ? RIVER_CUSTOMER_CARD_CLASS : "border-[#E7E5E1] bg-white shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_10px_22px_-12px_rgba(28,25,23,0.10)] hover:border-[#D6D3CD]"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {river ? <RiverCustomerBadge size="sm" /> : null}
          <h3 className="min-w-0 truncate text-[16px] font-bold leading-snug tracking-[-0.015em]">{job.who}</h3>
        </div>
        <b className="flex-none text-[16px] font-extrabold tabular-nums tracking-[-0.02em]">{job.price ? peso(job.price) : "₱0"}</b>
      </div>

      {job.paid || job.status === "accepted" || job.status === "in_bay" || sizeLabel ? (
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {job.paid ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#CDEBD9] bg-[#F0FBF5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#047857]">
            <CheckCircle2 size={12} strokeWidth={2} aria-hidden />Paid
          </span>
        ) : null}
        {job.status === "accepted" || job.status === "in_bay" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CDEBD9] bg-[#F0FBF5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#047857]">
            <span className="size-1.5 rounded-full bg-[#059669]" aria-hidden />
            {job.status === "in_bay" ? (job.bayName ? `In ${job.bayName}` : "In bay") : "Accepted"}
          </span>
        ) : null}
        {sizeLabel ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E7E5E1] bg-[#FAFAF9] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#57534E]">
            <Car size={12} strokeWidth={1.8} aria-hidden />{sizeLabel}
          </span>
        ) : null}
      </div>
      ) : null}

      <div className="mt-3.5 space-y-1.5 text-[13.5px] font-medium text-[#57534E]">
        <p className="flex items-center gap-2 text-ink">
          <Sparkles size={15} strokeWidth={1.8} className="flex-none text-[#787570]" aria-hidden />
          <span className="min-w-0 truncate">{job.serviceName}</span>
        </p>
        <p className="flex items-center gap-2">
          <Clock3 size={15} strokeWidth={1.8} className="flex-none text-[#787570]" aria-hidden />
          <span>{job.slotLabel}</span>
        </p>
      </div>

      <div className="mt-auto pt-4">
        <p className="mb-3 flex items-center justify-between border-t border-[#F0EFEA] pt-3 text-[12px] font-medium text-[#787570]">
          <span>Booking ref</span>
          <span className="font-mono font-semibold text-[#57534E]">{job.ref}</span>
        </p>
        {requested ? (
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" fullWidth disabled={busy} data-auth="action" onClick={() => void run((id) => declineJob(id, job))}>
              Decline
            </Button>
            <Button size="sm" fullWidth disabled={busy} data-auth="action" onClick={() => void run((id) => acceptJob(id, job))}>
              Accept
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            fullWidth
            disabled={busy}
            data-auth="action"
            leadingIcon={<Check size={15} strokeWidth={2.2} aria-hidden />}
            onClick={() => void run((id) => doneJob(id, job))}
          >
            Done
          </Button>
        )}
        {note ? <p role="alert" className="mt-2 text-[12.5px] font-semibold text-red-700">{note}</p> : null}
      </div>
    </article>
  );
}

export function OnlineBookingsSection({
  jobs,
  shopId,
  onChanged,
}: {
  jobs: Job[];
  shopId?: string;
  onChanged: () => void;
}) {
  const open = jobs
    .filter((j) => j.channel === "online" && (j.status === "requested" || j.status === "accepted" || j.status === "in_bay"))
    .sort((a, b) => Number(b.status === "requested") - Number(a.status === "requested"));
  if (open.length === 0) return null;

  return (
    <section aria-labelledby="bays-online-bookings" className="mt-8">
      <div className="mb-3 flex items-baseline justify-between gap-3 px-1">
        <h2 id="bays-online-bookings" className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">
          Online bookings
        </h2>
        <span className="text-[13px] font-semibold text-muted">{open.length} today</span>
      </div>
      <div className={ONLINE_BOOKING_GRID}>
        {open.map((job) => (
          <OnlineBookingCard key={job.id} job={job} shopId={shopId} onChanged={onChanged} />
        ))}
      </div>
    </section>
  );
}
