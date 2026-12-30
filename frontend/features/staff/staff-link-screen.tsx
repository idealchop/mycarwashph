"use client";
import { isRiverSource, RIVER_CUSTOMER_CARD_CLASS, RiverCustomerBadge } from "@/components/common/river-customer-badge";

import { Button, Input, cn } from "@river-apps/ui";
import { BarChart3, Camera, Check, Plus, ScanLine, Smartphone } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BottomSheet } from "@/components/shop/bottom-sheet";
import { RiverIcon, iconSrc } from "@/components/river-icon";
import { StaffPerformanceView } from "./staff-performance";
import { ApiError, api, type Booking, type QueueItem, type Service, type StaffLinkSession } from "@/lib/api";
import { peso } from "@/lib/format";
import { setStaffLinkToken } from "@/lib/staff-link";

const VEHICLE_SIZES = ["small", "medium", "large", "xl"] as const;
type VehicleSize = (typeof VEHICLE_SIZES)[number];

const SIZE_LABEL: Record<VehicleSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
  xl: "XL",
};

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

function formatElapsed(startedIso: string | null | undefined, now: number): string {
  if (!startedIso) return "00:00";
  const sec = Math.max(0, Math.floor((now - new Date(startedIso).getTime()) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function priceFor(serviceIds: string[], vehicleSize: string | null | undefined, services: Service[]): number {
  const sz = vehicleSize || "medium";
  return services
    .filter((s) => serviceIds.includes(s.id))
    .reduce((sum, s) => sum + (s.pricesBySize?.[sz] ?? s.pricesBySize?.medium ?? 0), 0);
}

function namesFor(serviceIds: string[], services: Service[]): string {
  return services.filter((s) => serviceIds.includes(s.id)).map((s) => s.name).join(" · ") || "Car wash";
}

function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
}

/** Dedicated Carwash & Detailing Staff screen (/s/[token], modeled on Barbers.ph /b/[token]). */
export function StaffLinkScreen({ token }: { token: string }) {
  const now = useNow();
  const [session, setSession] = useState<StaffLinkSession | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [perfOpen, setPerfOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pickingService, setPickingService] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const loadShopData = useCallback(async (shopId: string, myBayId: string | null) => {
    const [svcRes, bRes, qRes] = await Promise.all([
      api<{ data: Service[] }>(`/businesses/${shopId}/services`),
      api<{ data: Booking[] }>(`/businesses/${shopId}/bookings`),
      api<{ data: QueueItem[] }>(`/businesses/${shopId}/queue`),
    ]);
    setServices(svcRes.data.filter((s) => s.active !== false));
    setBookings(bRes.data);
    setQueue(qRes.data);
    // Restore active in_bay wash for this staff's bay if one is already running.
    if (myBayId) {
      const running = qRes.data.find((q) => q.status === "in_bay" && q.bayId === myBayId);
      if (running) setActiveId((prev) => prev ?? running.id);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    setStaffLinkToken(token);
    api<{ data: StaffLinkSession }>("/public/staff-link")
      .then(async (res) => {
        if (!alive) return;
        setRecoveryError(null);
        setSession(res.data);
        await loadShopData(res.data.business.id, res.data.bay?.id ?? null);
      })
      .catch((e: Error) => {
        if (!alive) return;
        if (e instanceof ApiError && (e.status === 404 || e.status === 401)) {
          setStaffLinkToken(null);
          setRecoveryError("This staff link was reset or turned off. Ask the shop owner for your new link.");
        } else {
          setRecoveryError(e.message || "Could not open your staff link right now.");
        }
      });
    return () => { alive = false; };
  }, [token, reloadTick, loadShopData]);

  // Periodic light refresh for incoming online bookings when on the open screen.
  useEffect(() => {
    if (!session || perfOpen || scanning) return;
    const id = window.setInterval(() => {
      void loadShopData(session.business.id, session.bay?.id ?? null).catch(() => {});
    }, 20_000);
    return () => window.clearInterval(id);
  }, [session, perfOpen, scanning, loadShopData]);

  const activeItem = useMemo(() => {
    if (!activeId) return null;
    return queue.find((q) => q.id === activeId && q.status === "in_bay") ?? null;
  }, [queue, activeId]);

  const waitingBookings = useMemo(() => {
    const queuedBookingIds = new Set(queue.map((q) => q.bookingId).filter(Boolean));
    return bookings
      .filter((b) => !queuedBookingIds.has(b.id) && (b.status === "requested" || b.status === "accepted"))
      .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  }, [bookings, queue]);

  async function syncBayOccupancy(shopId: string, bay: StaffLinkSession["bay"], wantOccupied: boolean) {
    if (!bay) return;
    try {
      const res = await api<{ data: { id: string; name: string; hasCustomer?: boolean; occupiedAt?: string | null } }>(
        `/businesses/${shopId}/bays/${bay.id}/toggle`,
        { method: "POST", body: { occupied: wantOccupied } },
      );
      setSession((prev) =>
        prev && prev.bay
          ? { ...prev, bay: { id: res.data.id, name: res.data.name, hasCustomer: Boolean(res.data.hasCustomer), occupiedAt: res.data.occupiedAt ?? null } }
          : prev,
      );
    } catch {
      /* bay sync is best-effort so staff can still finish washes */
    }
  }

  async function startWalkIn() {
    if (!session || busy || activeItem) return;
    const firstSvc = services[0];
    if (!firstSvc) {
      setNote("Ask the owner to add at least one wash service first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const created = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue`, {
        method: "POST",
        body: {
          serviceIds: [firstSvc.id],
          vehicleSize: "medium",
          bayId: session.bay?.id ?? undefined,
        },
      });
      const started = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue/${created.data.id}`, {
        method: "PATCH",
        body: { status: "in_bay", bayId: session.bay?.id ?? null },
      });
      setQueue((prev) => [started.data, ...prev.filter((q) => q.id !== started.data.id)]);
      setActiveId(started.data.id);
      await syncBayOccupancy(session.business.id, session.bay, true);
    } catch (e) {
      setNote((e as Error).message || "Could not start wash. Tap again.");
    } finally {
      setBusy(false);
    }
  }

  async function completeActive() {
    if (!session || !activeItem || busy) return;
    setBusy(true);
    setNote("");
    try {
      const amount = activeItem.totalCentavos ?? priceFor(activeItem.serviceIds, activeItem.vehicleSize, services);
      await api(`/businesses/${session.business.id}/queue/${activeItem.id}`, {
        method: "PATCH",
        body: {
          status: "paid",
          sale: { amountCentavos: amount, method: "cash" },
        },
      });
      setActiveId(null);
      await syncBayOccupancy(session.business.id, session.bay, false);
      await loadShopData(session.business.id, session.bay?.id ?? null);
      setNote(`Wash completed · ${peso(amount) || "₱0"}`);
    } catch (e) {
      setNote((e as Error).message || "Could not complete wash. Tap again.");
    } finally {
      setBusy(false);
    }
  }

  async function acceptWaitingBooking(b: Booking) {
    if (!session || busy) return;
    if (activeItem) {
      setNote("Complete your current wash first.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      if (b.status === "requested") {
        await api(`/businesses/${session.business.id}/bookings/${b.id}/accept`, { method: "POST" });
      }
      const created = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue`, {
        method: "POST",
        body: {
          bookingId: b.id,
          source: "booking",
          customerName: b.customerSnapshot.name,
          serviceIds: b.serviceIds.length ? b.serviceIds : services[0] ? [services[0].id] : [],
          vehicleSize: (b.vehicleSize as VehicleSize) || "medium",
          bayId: session.bay?.id ?? undefined,
        },
      });
      const started = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue/${created.data.id}`, {
        method: "PATCH",
        body: { status: "in_bay", bayId: session.bay?.id ?? null },
      });
      setQueue((prev) => [started.data, ...prev.filter((q) => q.id !== started.data.id)]);
      setActiveId(started.data.id);
      setBookings((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: "in_bay" } : x)));
      await syncBayOccupancy(session.business.id, session.bay, true);
    } catch (e) {
      setNote((e as Error).message || "Could not start that booking.");
    } finally {
      setBusy(false);
    }
  }

  async function updateActiveOrder(patch: { serviceIds?: string[]; vehicleSize?: VehicleSize }) {
    if (!session || !activeItem) return;
    const res = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue/${activeItem.id}`, {
      method: "PATCH",
      body: patch,
    });
    setQueue((prev) => prev.map((q) => (q.id === res.data.id ? res.data : q)));
  }

  if (recoveryError) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col items-center justify-center bg-canvas px-5 pb-10 text-center text-ink">
        <RiverIcon name="queue" size={96} className="block" />
        <h1 className="mt-5 text-[24px] font-extrabold tracking-[-0.03em]">Link not working</h1>
        <p className="mt-2 text-[14.5px] font-medium text-muted">{recoveryError}</p>
        <div className="mt-6 flex w-full flex-col gap-2">
          <Button fullWidth onClick={() => setReloadTick((t) => t + 1)}>Try again</Button>
          <Button fullWidth variant="secondary" href="/home">Go to Home</Button>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-[402px] flex-col items-center justify-center bg-black px-5 pb-10 text-center text-on-ink">
        <RiverIcon name="carwash" size={96} className="block" />
        <h1 className="mt-5 text-[24px] font-extrabold tracking-[-0.03em]">Opening your bay…</h1>
        <p className="mt-2 text-[14.5px] font-medium text-on-ink-muted">No sign-in needed. This link is just for you.</p>
      </main>
    );
  }

  if (perfOpen) {
    return <StaffPerformanceView session={session} services={services} onBack={() => setPerfOpen(false)} />;
  }

  const live = Boolean(activeItem);
  const clockNow = new Date(now).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
  const elapsed = live ? formatElapsed(activeItem?.startedAt ?? activeItem?.createdAt, now) : "00:00";
  const activePrice = activeItem ? (activeItem.totalCentavos ?? priceFor(activeItem.serviceIds, activeItem.vehicleSize, services)) : 0;
  const activeLabel = activeItem ? namesFor(activeItem.serviceIds, services) : "";

  const tileCls =
    "relative mt-4 inline-flex aspect-square w-full flex-col items-center overflow-hidden rounded-[28px] bg-white/14 pt-6 text-on-ink shadow-[0_10px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] ring-1 ring-white/40";

  return (
    <main
      className={cn(
        "relative mx-auto flex min-h-dvh w-full max-w-[402px] flex-col px-5 pb-10 pt-5 text-on-ink",
        live ? "live-hero live-hero-screen isolate overflow-hidden" : "bg-black",
      )}
    >
      {live ? null : (
        <header className="relative z-10 flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={session.business.logoUrl || iconSrc("home", 44)}
            alt=""
            width={44}
            height={44}
            className="size-11 flex-none rounded-[14px] bg-white/10 object-cover p-1 ring-1 ring-white/15"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-[-0.02em]">{session.business.name}</h1>
            <p className="truncate text-[13px] font-semibold text-on-ink-muted">
              {session.name}
              {session.bay ? ` · ${session.bay.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label="Performance"
            onClick={() => setPerfOpen(true)}
            className="ml-auto inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-[13px] font-bold text-on-ink ring-1 ring-white/15 transition-colors hover:bg-white/20"
          >
            <BarChart3 size={16} strokeWidth={2} aria-hidden />
            Performance
          </button>
        </header>
      )}

      {note ? (
        <p
          role="status"
          className="relative z-10 mt-3 rounded-[14px] bg-white/12 px-3.5 py-2.5 text-center text-[13px] font-bold text-on-ink ring-1 ring-white/15"
        >
          {note}
        </p>
      ) : null}

      {scanning ? (
        <StaffTicketScanner
          shopId={session.business.id}
          bayId={session.bay?.id ?? null}
          onCancel={() => setScanning(false)}
          onVerified={async (q) => {
            setScanning(false);
            setQueue((prev) => [q, ...prev.filter((item) => item.id !== q.id)]);
            const started = await api<{ data: QueueItem }>(`/businesses/${session.business.id}/queue/${q.id}`, {
              method: "PATCH",
              body: { status: "in_bay", bayId: session.bay?.id ?? null },
            });
            setQueue((prev) => [started.data, ...prev.filter((item) => item.id !== started.data.id)]);
            setActiveId(started.data.id);
            await syncBayOccupancy(session.business.id, session.bay, true);
          }}
        />
      ) : (
        <>
          <section className="relative z-10 flex min-h-0 flex-1 flex-col justify-center py-4" aria-label="Current bay">
            {live ? (
              <div className="flex flex-col items-center">
                <p className="text-center text-[13px] font-bold uppercase tracking-[0.08em] text-on-ink-muted">
                  {session.bay?.name || "In bay"} · {activeItem?.customerName || "Walk-in"}
                </p>
                <div className={tileCls}>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${elapsed}. Tap to complete wash`}
                    onClick={() => void completeActive()}
                    className="absolute inset-0 z-10 flex cursor-pointer touch-manipulation flex-col items-center pt-6 active:bg-white/10"
                  >
                    <span className="text-[48px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">{elapsed}</span>
                    <span className="mt-1.5 text-[13.5px] font-semibold text-on-ink-muted">
                      {busy ? "saving…" : "tap to complete"}
                    </span>
                    <span className="mt-2 max-w-[85%] truncate rounded-full bg-black/35 px-3 py-1 text-[12px] font-bold text-on-ink">
                      {activeLabel} · {peso(activePrice) || "₱0"}
                    </span>
                  </button>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons3d/carwash/256/foam.webp"
                    alt=""
                    width={220}
                    height={220}
                    className="pointer-events-none absolute bottom-3 left-1/2 size-[58%] -translate-x-1/2 object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPickingService(true)}
                  className="mt-4 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-4 text-[14px] font-bold text-on-ink ring-1 ring-white/30 transition-colors hover:bg-white/25"
                >
                  <Plus size={16} strokeWidth={2.25} aria-hidden />
                  Add service · {SIZE_LABEL[(activeItem?.vehicleSize as VehicleSize) || "medium"]}
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <p className="text-center text-[17px] font-semibold tabular-nums text-on-ink-muted">{clockNow}</p>
                <h2 className="mt-2 max-w-full text-center text-[38px] font-extrabold leading-none tracking-[-0.04em]">
                  The bay is open
                </h2>
                <button
                  type="button"
                  disabled={busy}
                  aria-label="00:00. Tap to start wash"
                  onClick={() => void startWalkIn()}
                  className={cn(
                    tileCls,
                    "cursor-pointer touch-manipulation transition-[transform,background-color] hover:bg-white/20 active:scale-[0.98] active:bg-white/10",
                  )}
                >
                  <span className="relative text-[48px] font-extrabold leading-none tracking-[-0.04em] tabular-nums">00:00</span>
                  <span className="relative mt-1.5 text-[13.5px] font-semibold text-on-ink-muted">
                    {busy ? "starting…" : "tap to start wash"}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons3d/carwash/256/carwash.webp"
                    alt=""
                    width={220}
                    height={220}
                    className="pointer-events-none absolute bottom-3 left-1/2 size-[58%] -translate-x-1/2 object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
                  />
                </button>
                <button
                  type="button"
                  aria-label="Scan QR"
                  onClick={() => { setNote(""); setScanning(true); }}
                  className="mt-4 inline-flex cursor-pointer items-center gap-2 py-2 text-[16px] font-semibold text-on-ink transition-opacity hover:opacity-80"
                >
                  <ScanLine size={20} strokeWidth={2} aria-hidden />
                  Scan QR
                </button>
              </div>
            )}
          </section>

          {!live && waitingBookings.length > 0 ? (
            <section className="relative z-10 mt-3" aria-label="Waiting online bookings">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[12.5px] font-extrabold uppercase tracking-[0.04em] text-on-ink-muted">Waiting</h2>
                <span className="text-[12px] font-bold text-on-ink-muted">{waitingBookings.length}</span>
              </div>
              <ul className="mt-2.5 flex flex-col gap-3">
                {waitingBookings.map((b) => {
                  const river = isRiverSource(b.source);
                  const price = priceFor(b.serviceIds, b.vehicleSize, services);
                  return (
                    <li
                      key={b.id}
                      data-river-app={river ? "true" : undefined}
                      className={`rounded-[22px] border px-4 py-3.5 text-ink ${river ? RIVER_CUSTOMER_CARD_CLASS : "border-[#E7E5E1] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.3)]"}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {river ? <RiverCustomerBadge size="sm" /> : null}
                          <div className="min-w-0">
                            <b className="block truncate text-[15.5px] font-extrabold">{b.customerSnapshot.name}</b>
                            <p className="mt-0.5 truncate text-[13px] font-medium text-muted">
                              {namesFor(b.serviceIds, services)} · {timeOf(b.scheduledStart)}
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-[12.5px] font-semibold text-muted">
                        {b.reference}
                        {b.vehicleSize ? ` · ${SIZE_LABEL[(b.vehicleSize as VehicleSize) || "medium"] ?? b.vehicleSize}` : ""}
                        {price > 0 ? ` · ${peso(price)}` : ""}
                      </p>
                      <Button className="mt-3" size="sm" fullWidth disabled={busy} onClick={() => void acceptWaitingBooking(b)}>
                        Accept
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {live && pickingService && activeItem ? (
            <ServicePickerSheet
              item={activeItem}
              services={services}
              onUpdate={updateActiveOrder}
              onClose={() => setPickingService(false)}
            />
          ) : null}
        </>
      )}
    </main>
  );
}

/** Add/remove wash & detailing services and adjust vehicle size while a car is in the bay. */
function ServicePickerSheet({
  item,
  services,
  onUpdate,
  onClose,
}: {
  item: QueueItem;
  services: Service[];
  onUpdate: (patch: { serviceIds?: string[]; vehicleSize?: VehicleSize }) => Promise<void>;
  onClose: () => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const currentSize = (item.vehicleSize as VehicleSize) || "medium";
  const selected = new Set(item.serviceIds);

  async function toggleService(svcId: string) {
    const next = new Set(selected);
    if (next.has(svcId)) {
      if (next.size <= 1) return;
      next.delete(svcId);
    } else {
      next.add(svcId);
    }
    setBusyId(svcId);
    try {
      await onUpdate({ serviceIds: [...next] });
    } finally {
      setBusyId(null);
    }
  }

  async function pickSize(sz: VehicleSize) {
    if (sz === currentSize) return;
    setBusyId(sz);
    try {
      await onUpdate({ vehicleSize: sz });
    } finally {
      setBusyId(null);
    }
  }

  const total = item.totalCentavos ?? priceFor(item.serviceIds, currentSize, services);

  return (
    <BottomSheet
      title="Wash & detailing"
      subtitle={`${namesFor(item.serviceIds, services)} · ${peso(total) || "₱0"}`}
      onClose={onClose}
      footer={<Button fullWidth onClick={onClose}>Done</Button>}
    >
      <div className="space-y-4 pb-2 text-ink">
        <div>
          <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.04em] text-muted">Vehicle size</p>
          <div className="grid grid-cols-4 gap-1.5">
            {VEHICLE_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                disabled={busyId !== null}
                onClick={() => void pickSize(sz)}
                aria-pressed={currentSize === sz}
                className={cn(
                  "h-9 cursor-pointer rounded-full text-[13px] font-bold transition-colors",
                  currentSize === sz ? "bg-ink text-on-ink" : "bg-[#F4F4F2] text-ink hover:bg-grey-200",
                )}
              >
                {SIZE_LABEL[sz]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.04em] text-muted">Services</p>
          <ul className="flex flex-col gap-2">
            {services.map((svc) => {
              const on = selected.has(svc.id);
              const price = svc.pricesBySize?.[currentSize] ?? svc.pricesBySize?.medium ?? 0;
              return (
                <li key={svc.id}>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void toggleService(svc.id)}
                    aria-pressed={on}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[16px] border px-3.5 py-2.5 text-left transition-colors",
                      on ? "border-ink bg-[#FAFAF9]" : "border-[#E7E5E1] bg-white hover:bg-[#FAFAF9]",
                    )}
                  >
                    <div className="min-w-0">
                      <b className="block truncate text-[14px] font-bold text-ink">{svc.name}</b>
                      <small className="text-[12.5px] font-semibold text-muted">{peso(price) || "₱0"}</small>
                    </div>
                    <span
                      className={cn(
                        "inline-flex size-6 flex-none items-center justify-center rounded-full",
                        on ? "bg-ink text-on-ink" : "border border-[#D6D3CD] bg-white",
                      )}
                    >
                      {on ? <Check size={14} strokeWidth={2.5} aria-hidden /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </BottomSheet>
  );
}

/** Inline QR / booking code scanner for staff to check in River Mobile & online tickets. */
function StaffTicketScanner({
  shopId,
  bayId,
  onCancel,
  onVerified,
}: {
  shopId: string;
  bayId: string | null;
  onCancel: () => void;
  onVerified: (q: QueueItem) => Promise<void>;
}) {
  const [payload, setPayload] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

  const verify = useCallback(async (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ data: { queueItem: QueueItem } }>(`/businesses/${shopId}/bookings/verify`, {
        method: "POST",
        body: { payload: code, ...(bayId ? { bayId } : {}) },
      });
      await onVerified(res.data.queueItem);
    } catch (e) {
      setError((e as Error).message || "Could not verify that booking code.");
    } finally {
      setBusy(false);
    }
  }, [shopId, bayId, onVerified]);

  useEffect(() => {
    if (!camera || !hasDetector) return;
    let alive = true;
    let stream: MediaStream | null = null;
    type Detector = { detect: (s: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
    const Ctor = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector = new Ctor({ formats: ["qr_code"] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(
      (s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          void v.play();
        }
        const tick = async () => {
          if (!alive || !v) return;
          if (v.readyState >= 2) {
            const hits = await detector.detect(v).catch(() => []);
            if (hits[0]?.rawValue) {
              setCamera(false);
              setPayload(hits[0].rawValue);
              void verify(hits[0].rawValue);
              return;
            }
          }
          window.setTimeout(tick, 350);
        };
        void tick();
      },
      () => {
        setError("Camera access was denied. Type the booking code below instead.");
        setCamera(false);
      },
    );
    return () => {
      alive = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera, hasDetector, verify]);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void verify(payload);
  }

  return (
    <section className="relative z-10 mt-5 flex flex-1 flex-col rounded-[24px] border border-[#E7E5E1] bg-white p-4 text-ink">
      <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">Scan customer ticket</h2>
      <p className="mt-1 text-[13px] font-medium text-muted">
        Point the camera at the customer’s River Mobile QR, or enter their booking code.
      </p>
      <div className="relative mt-3 flex aspect-square w-full items-center justify-center overflow-hidden rounded-[22px] bg-ink">
        {camera ? (
          <video ref={videoRef} className="size-full object-cover" muted playsInline />
        ) : (
          <ScanLine size={72} strokeWidth={1.3} className="text-on-ink-muted" />
        )}
        <span aria-hidden className="pointer-events-none absolute inset-8 rounded-[18px] border-2 border-dashed border-white/40" />
      </div>
      {hasDetector ? (
        <Button
          className="mt-3"
          fullWidth
          variant="secondary"
          leadingIcon={<Camera size={18} aria-hidden />}
          onClick={() => setCamera((c) => !c)}
        >
          {camera ? "Stop camera" : "Open camera"}
        </Button>
      ) : null}
      <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
        <Input
          label="Booking code"
          placeholder="MCW1.… or MCW-4821"
          value={payload}
          onChange={(e) => setPayload(e.target.value)}
          error={error ?? undefined}
          autoCapitalize="characters"
        />
        <Button type="submit" fullWidth disabled={busy || !payload.trim()}>
          {busy ? "Checking…" : "Verify & start wash"}
        </Button>
        <Button type="button" fullWidth variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </form>
    </section>
  );
}
