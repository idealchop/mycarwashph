"use client";
import { Check, Pencil, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { OnlineBookingsSection } from "@/components/bookings/online-booking-card";
import { PageBack } from "@/components/shop/page-back";
import { ShopSwitcher } from "@/components/shop/shop-switcher";
import { api, type Bay, type BayStaffMember } from "@/lib/api";
import { useShop } from "@/lib/shop-context";
import { useToday } from "@/lib/today";
import { EditBaySheet } from "./edit-bay-sheet";

const timeOf = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }) : "";

/**
 * Owner & Staff Bays: one card per physical wash bay at the open location.
 * Tap a card to toggle occupied (emerald glow + Done footer); owners edit/add/delete bays and view per-bay sales.
 */
export function QueueBoard() {
  const { me, shop } = useShop();
  const today = useToday(shop);
  const [bays, setBays] = useState<Bay[]>([]);
  const [staff, setStaff] = useState<BayStaffMember[]>([]);
  const [ready, setReady] = useState(false);
  const [busyAdd, setBusyAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const shopId = shop?.id;
  const owner = shop?.role === "owner";
  const multiLocation = owner && (me?.businesses?.length ?? 0) > 1;

  const loadBays = useCallback(async () => {
    if (!shopId) {
      setBays([]);
      setStaff([]);
      setReady(true);
      return;
    }
    try {
      const [bRes, sRes] = await Promise.all([
        api<{ data: Bay[] }>(`/businesses/${shopId}/bays`),
        api<{ data: BayStaffMember[] }>(`/businesses/${shopId}/bays/staff`).catch(() => ({ data: [] })),
      ]);
      setBays(bRes.data);
      setStaff(sRes.data);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setReady(true);
    }
  }, [shopId]);

  useEffect(() => {
    let alive = true;
    if (!shopId) {
      Promise.resolve().then(() => { if (alive) { setBays([]); setStaff([]); setReady(true); } });
      return () => { alive = false; };
    }
    Promise.all([
      api<{ data: Bay[] }>(`/businesses/${shopId}/bays`),
      api<{ data: BayStaffMember[] }>(`/businesses/${shopId}/bays/staff`).catch(() => ({ data: [] })),
    ])
      .then(([bRes, sRes]) => {
        if (!alive) return;
        setBays(bRes.data);
        setStaff(sRes.data);
        setEditingId(null);
        setReady(true);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setNote(e.message);
        setReady(true);
      });
    return () => { alive = false; };
  }, [shopId]);

  async function toggleBay(bay: Bay, nextActive: boolean) {
    if (!shopId) return;
    setNote("");
    // Optimistic update
    const nowIso = new Date().toISOString();
    setBays((prev) =>
      prev.map((b) =>
        b.id === bay.id ? { ...b, hasCustomer: nextActive, occupiedAt: nextActive ? (b.occupiedAt ?? nowIso) : null } : b,
      ),
    );
    try {
      const res = await api<{ data: Bay }>(`/businesses/${shopId}/bays/${bay.id}/toggle`, {
        method: "POST",
        body: { hasCustomer: nextActive },
      });
      setBays((prev) => prev.map((b) => (b.id === bay.id ? res.data : b)));
    } catch (e) {
      setNote((e as Error).message);
      void loadBays();
    }
  }

  async function addBay() {
    if (!shopId || !owner || busyAdd) return;
    setBusyAdd(true);
    setNote("");
    try {
      const nextNum = bays.length + 1;
      const res = await api<{ data: Bay }>(`/businesses/${shopId}/bays`, {
        method: "POST",
        body: { name: `Bay ${nextNum}`, active: true, sortOrder: bays.length },
      });
      setBays((prev) => [...prev, res.data]);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusyAdd(false);
    }
  }

  const editing = editingId ? bays.find((b) => b.id === editingId) : undefined;
  const busyCount = bays.filter((b) => b.hasCustomer).length;

  return (
    <div className="mx-auto w-full max-w-[402px] px-4 pb-10 pt-4 sm:max-w-[640px] lg:max-w-[1040px] lg:px-[30px] lg:pt-6">
      <header className="border-b border-line px-1 pb-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-1">
            <PageBack fallback="/home" />
            <div className="min-w-0">
              <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em]">Bays</h1>
              <p className="mt-1 text-[14px] font-medium text-muted">
                {bays.length} {bays.length === 1 ? "bay" : "bays"} · {busyCount} active
              </p>
            </div>
          </div>
          {multiLocation ? (
            <div className="flex w-full min-w-0 sm:w-auto">
              <ShopSwitcher prominent className="h-11 w-full sm:w-auto sm:min-w-[220px] sm:max-w-[320px]" />
            </div>
          ) : null}
        </div>
      </header>

      {note ? <p role="alert" className="mt-4 rounded-[14px] bg-red-50 px-3.5 py-2.5 text-[13px] font-semibold text-red-700">{note}</p> : null}

      {!ready ? (
        <div role="status" aria-label="Loading bays" className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          <span className="h-[236px] animate-pulse rounded-[22px] bg-grey-100" />
          <span className="h-[236px] animate-pulse rounded-[22px] bg-grey-100" />
        </div>
      ) : (
        <div className="mt-5">
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5" aria-label="Bays">
            {bays.map((bay) => {
              const assigned = bay.staffId ? staff.find((s) => s.id === bay.staffId) : undefined;
              return (
                <BayCard
                  key={bay.id}
                  bay={bay}
                  photo={assigned?.photoUrl ?? undefined}
                  canEdit={owner}
                  onToggle={(next) => void toggleBay(bay, next)}
                  onEdit={() => setEditingId(bay.id)}
                />
              );
            })}
            {owner ? (
              <li>
                <button
                  type="button"
                  disabled={busyAdd}
                  onClick={() => void addBay()}
                  className="flex h-full min-h-[120px] w-full cursor-pointer items-center justify-center gap-3 rounded-[22px] border border-dashed border-[#D4D4D8] bg-white/60 px-4 py-4 text-[14px] font-medium text-[#71717A] transition-colors hover:border-[#A1A1AA] hover:bg-white hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-60 sm:min-h-[256px] sm:flex-col"
                >
                  <span className="inline-flex size-10 items-center justify-center rounded-[14px] border border-[#EEEEF1] bg-white shadow-[0_1px_2px_rgba(16,16,24,0.04)]">
                    <Plus size={17} strokeWidth={1.6} aria-hidden />
                  </span>
                  <span>{busyAdd ? "Adding…" : "Add bay"}</span>
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      )}

      <OnlineBookingsSection jobs={today.jobs} shopId={shopId} onChanged={today.reload} />

      {owner ? (
        <div className="mt-8 flex justify-end px-1">
          <Link href="/history" className="text-[13px] font-semibold text-muted hover:text-ink hover:underline">
            View past wash history
          </Link>
        </div>
      ) : null}

      {editing && shopId ? (
        <EditBaySheet
          key={editing.id}
          shopId={shopId}
          bay={editing}
          bays={bays}
          staff={staff}
          onClose={() => setEditingId(null)}
          onSaved={() => void loadBays()}
        />
      ) : null}
    </div>
  );
}

/** One bay card: tap to toggle active. Edit pencil sits above the tap area (owner-only). */
function BayCard({
  bay,
  photo,
  canEdit,
  onToggle,
  onEdit,
}: {
  bay: Bay;
  photo?: string;
  canEdit: boolean;
  onToggle: (next: boolean) => void;
  onEdit: () => void;
}) {
  const busy = Boolean(bay.hasCustomer);
  const label = bay.name;

  return (
    <li
      className={`group relative flex min-h-[224px] flex-col items-center justify-center rounded-[22px] border bg-white px-5 pb-6 pt-12 text-center text-ink transition-[border-color,box-shadow,transform] duration-200 ease-out has-[[data-bay-toggle]:active]:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none sm:min-h-[256px] ${
        busy
          ? "border-[#059669] shadow-[0_1px_2px_rgba(6,78,59,0.08),0_0_0_4px_rgba(16,185,129,0.10),0_12px_28px_-12px_rgba(5,150,105,0.32),0_28px_48px_-28px_rgba(5,150,105,0.30)] hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(6,78,59,0.08),0_0_0_4px_rgba(16,185,129,0.13),0_18px_36px_-14px_rgba(5,150,105,0.36),0_32px_56px_-28px_rgba(5,150,105,0.32)]"
          : "border-[#E7E5E1] shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.12),0_24px_40px_-24px_rgba(28,25,23,0.12)] hover:-translate-y-0.5 hover:border-[#D6D3CD] hover:shadow-[0_1px_1px_rgba(28,25,23,0.03),0_4px_8px_-2px_rgba(28,25,23,0.06),0_18px_32px_-12px_rgba(28,25,23,0.16),0_32px_48px_-24px_rgba(28,25,23,0.16)]"
      }`}
    >
      <button
        type="button"
        data-bay-toggle
        aria-pressed={busy}
        aria-label={`${label}, ${busy ? "active" : "inactive"}. Tap to mark ${busy ? "inactive" : "active"}.`}
        onClick={() => onToggle(!busy)}
        className="absolute inset-0 cursor-pointer touch-manipulation rounded-[22px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      />

      {canEdit ? (
        <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            aria-label={`Edit ${label}`}
            title="Edit bay"
            aria-haspopup="dialog"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-transparent text-[#787570] transition-[background-color,border-color,color,box-shadow,transform] duration-150 hover:border-[#E7E5E1] hover:bg-[#FAFAF9] hover:text-[#292524] hover:shadow-[0_1px_2px_rgba(28,25,23,0.06)] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <Pencil size={15} strokeWidth={1.6} aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="pointer-events-none relative flex w-full min-w-0 flex-col items-center">
        {photo ? (
          <span
            className={`relative inline-flex size-[78px] overflow-hidden rounded-full transition-[box-shadow] duration-200 ${
              busy
                ? "shadow-[0_0_0_2px_#ffffff,0_0_0_4px_#059669,0_0_0_8px_rgba(16,185,129,0.14),0_8px_18px_-8px_rgba(5,150,105,0.5)]"
                : "shadow-[0_0_0_1px_rgba(28,25,23,0.08),0_0_0_5px_rgba(250,250,249,1),0_4px_10px_-8px_rgba(28,25,23,0.25)]"
            }`}
            aria-hidden
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" draggable={false} className="size-full rounded-full object-cover" />
            <span className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/10" />
          </span>
        ) : (
          <span
            className={`inline-flex size-[78px] items-center justify-center rounded-full bg-gradient-to-b transition-[color,box-shadow] duration-200 ${
              busy
                ? "from-[#F0FBF5] to-[#D5F2E3] text-[#047857] ring-1 ring-inset ring-[#BFE8D2] shadow-[0_0_0_5px_rgba(236,250,243,1),0_6px_14px_-8px_rgba(5,150,105,0.45),inset_0_1px_0_rgba(255,255,255,0.9)]"
                : "from-[#FAFAF9] to-[#EFEEEB] text-[#787570] ring-1 ring-inset ring-[#E7E5E1] shadow-[0_0_0_5px_rgba(250,250,249,1),0_4px_10px_-8px_rgba(28,25,23,0.25),inset_0_1px_0_rgba(255,255,255,1)]"
            }`}
            aria-hidden
          >
            <UserRound size={38} strokeWidth={1.5} />
          </span>
        )}

        <div className="mt-5 flex w-full min-w-0 items-center justify-center gap-2">
          <b title={label} className="truncate text-[18px] font-semibold leading-6 tracking-[-0.025em]">{label}</b>
          {busy ? (
            <span className="relative inline-flex size-2 flex-none" aria-hidden>
              <span className="absolute inset-0 animate-ping rounded-full bg-[#10B981] opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-[#059669]" />
            </span>
          ) : null}
        </div>

        <p className={`mt-1 min-h-[18px] text-[12.5px] font-medium leading-[18px] tabular-nums ${busy ? "text-[#047857]" : "text-[#A1A1AA]"}`}>
          {busy ? (bay.occupiedAt ? `Active · ${timeOf(bay.occupiedAt)}` : "Active") : null}
        </p>
      </div>

      {busy ? (
        <div
          className="relative z-10 mt-3 w-full border-t border-[#E7EFEA] pt-3"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label={`Done · free ${label}`}
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle(false); }}
            className="flex h-11 w-full cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-[14px] border border-[#CDEBD9] bg-[#F0FBF5] px-4 text-[14px] font-semibold text-[#047857] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(6,78,59,0.05)] transition-colors hover:border-[#A7DDBF] hover:bg-[#E0F5EA] active:bg-[#D5F2E3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669]"
          >
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#059669] text-white" aria-hidden>
              <Check size={12} strokeWidth={2.6} />
            </span>
            Done
          </button>
        </div>
      ) : null}
    </li>
  );
}
