"use client";

import { cn } from "@river-apps/ui";
import { ChevronLeft, ChevronRight, Smartphone, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { InstallPanel } from "@/components/pwa/install-panel";
import { RiverIcon } from "@/components/river-icon";
import { api, type Service, type StaffLinkSession, type StaffOwnSales } from "@/lib/api";
import { dayKeyPHT, peso } from "@/lib/format";

const STAFF_INSTALL_FEATURES = [
  { art: <RiverIcon name="carwash" size={28} />, text: "Take cars in a tap" },
  { art: <RiverIcon name="ticket" size={28} />, text: "Scan customer tickets" },
  { art: <RiverIcon name="detailing" size={28} />, text: "See my washes and sales" },
];

const CARD =
  "rounded-[22px] border border-[#E7E5E1] bg-white p-4 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)]";

const compactKey = (d: Date) => dayKeyPHT(d).replaceAll("-", "");

function shiftDayKey(key: string, delta: number): string {
  const k = key.replaceAll("-", "");
  const noon = new Date(`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}T12:00:00+08:00`);
  return compactKey(new Date(noon.getTime() + delta * 86_400_000));
}

function formatDayLabel(key: string, todayKey: string): string {
  const d = new Date(`${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}T12:00:00+08:00`);
  const short = d.toLocaleDateString("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric" });
  if (key === todayKey) return `Today · ${short}`;
  if (key === shiftDayKey(todayKey, -1)) return `Yesterday · ${short}`;
  return d.toLocaleDateString("en-US", { timeZone: "Asia/Manila", weekday: "short", month: "short", day: "numeric" });
}

function compactPeso(centavos: number) {
  const n = centavos / 100;
  if (Math.abs(n) >= 1_000_000) return `₱${+(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `₱${+(n / 1_000).toFixed(1)}k`;
  return `₱${Math.round(n)}`;
}

function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" });
}

export function StaffPerformanceView({
  session,
  services,
  onBack,
}: {
  session: StaffLinkSession;
  services: Service[];
  onBack: () => void;
}) {
  const todayKey = compactKey(new Date());
  const [range, setRange] = useState<"today" | "7d" | "30d">("today");
  const [date, setDate] = useState(todayKey);
  const [sub, setSub] = useState<"sales" | "profile" | "install">("sales");
  const queryKey = `${session.business.id}:${range}:${date}`;
  const [state, setState] = useState<{ key: string; data: StaffOwnSales | null; error: string }>({ key: "", data: null, error: "" });
  const data = state.data;
  const loading = state.key !== queryKey;
  const error = state.key === queryKey ? state.error : "";

  useEffect(() => {
    let alive = true;
    const qs = `range=${range}&date=${date}`;
    api<{ data: StaffOwnSales }>(`/businesses/${session.business.id}/staff/me/sales?${qs}`)
      .then((r) => {
        if (alive) setState({ key: queryKey, data: r.data, error: "" });
      })
      .catch((e: Error) => {
        if (alive) setState((prev) => ({ key: queryKey, data: prev.data, error: e.message }));
      });
    return () => { alive = false; };
  }, [session.business.id, range, date, queryKey]);

  if (sub === "install") {
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[402px] bg-canvas px-4 pb-10 pt-4 text-ink">
        <button
          type="button"
          onClick={() => setSub("sales")}
          aria-label="Back"
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-grey-100"
        >
          <ChevronLeft size={22} />
        </button>
        <InstallPanel features={STAFF_INSTALL_FEATURES} />
      </main>
    );
  }

  if (sub === "profile") {
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[402px] bg-canvas px-4 pb-10 pt-4 text-ink">
        <header className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSub("sales")}
            aria-label="Back to Performance"
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-grey-100"
          >
            <ChevronLeft size={22} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.025em]">Profile</h1>
            <p className="truncate text-[13px] font-semibold text-muted">{session.business.name}</p>
          </div>
        </header>

        <section className={cn(CARD, "mt-4 flex flex-col items-center text-center")}>
          {session.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={session.photoUrl}
              alt={session.name}
              className="size-[84px] rounded-full object-cover ring-1 ring-[#E7E5E1]"
            />
          ) : (
            <span className="inline-flex size-[84px] items-center justify-center rounded-full bg-[#F4F4F2] text-muted" aria-hidden>
              <UserRound size={38} strokeWidth={1.7} />
            </span>
          )}
          <h2 className="mt-3.5 text-[21px] font-extrabold tracking-[-0.02em] text-ink">{session.name}</h2>
          <p className="mt-0.5 text-[13.5px] font-semibold text-muted">{session.business.name}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <span className="inline-flex items-center rounded-full bg-[#F4F4F2] px-3 py-1 text-[12px] font-bold text-ink">
              Staff
            </span>
            <span className="inline-flex items-center rounded-full bg-[#F0FBF5] px-3 py-1 text-[12px] font-bold text-[#047857]">
              {session.bay ? session.bay.name : "No bay assigned"}
            </span>
          </div>
        </section>

        <section className="mt-3 grid grid-cols-2 gap-3">
          <div className={CARD}>
            <p className="text-[12px] font-bold text-muted">This week</p>
            <b className="mt-1 block text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
              {peso(data?.week.totalCentavos ?? 0) || "₱0"}
            </b>
            <small className="text-[12px] font-semibold text-muted">
              {data?.week.cars ?? 0} {(data?.week.cars ?? 0) === 1 ? "car" : "cars"}
            </small>
          </div>
          <div className={CARD}>
            <p className="text-[12px] font-bold text-muted">Selected range</p>
            <b className="mt-1 block text-[22px] font-extrabold tabular-nums tracking-[-0.02em]">
              {peso(data?.totalCentavos ?? 0) || "₱0"}
            </b>
            <small className="text-[12px] font-semibold text-muted">
              {data?.cars ?? 0} {(data?.cars ?? 0) === 1 ? "car" : "cars"}
            </small>
          </div>
        </section>

        <p className="mt-4 px-2 text-center text-[12.5px] font-medium text-muted">
          Your shop owner manages your photo and bay assignment from Bays → Edit bay.
        </p>
      </main>
    );
  }

  const svcMap = new Map(services.map((s) => [s.id, s.name]));
  const total = data?.totalCentavos ?? 0;
  const cars = data?.cars ?? 0;
  const avg = cars > 0 ? Math.round(total / cars) : 0;

  return (
    <main className="mx-auto min-h-dvh w-full max-w-[402px] bg-canvas px-4 pb-10 pt-4 text-ink">
      <header className="flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to bay"
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-grey-100"
        >
          <ChevronLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.025em]">Performance</h1>
          <p className="truncate text-[13px] font-semibold text-muted">
            {session.name} · {session.business.name}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSub("profile")}
          className="inline-flex h-10 flex-none cursor-pointer items-center gap-1.5 rounded-full border border-[#E7E5E1] bg-white px-3 text-[13px] font-bold text-ink shadow-xs hover:bg-grey-50"
        >
          <UserRound size={15} strokeWidth={2} aria-hidden />
          Profile
        </button>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-[16px] bg-[#ECEBE8] p-1">
        {([
          ["today", "Today"],
          ["7d", "7 days"],
          ["30d", "30 days"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setRange(key)}
            aria-pressed={range === key}
            className={cn(
              "h-9 cursor-pointer rounded-[12px] text-[13px] font-bold transition-colors",
              range === key ? "bg-white text-ink shadow-xs" : "text-muted hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {range === "today" ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-[16px] border border-[#E7E5E1] bg-white px-2 py-1.5">
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => setDate((d) => shiftDayKey(d, -1))}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-grey-100"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="text-[13.5px] font-bold text-ink">{formatDayLabel(date, todayKey)}</span>
          <button
            type="button"
            aria-label="Next day"
            disabled={date >= todayKey}
            onClick={() => setDate((d) => shiftDayKey(d, 1))}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-grey-100 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 rounded-[16px] bg-white px-4 py-3 text-[13px] font-semibold text-[#C2410C]">
          {error}
        </p>
      ) : null}

      <section className={cn(CARD, "mt-3")}>
        <p className="text-[12.5px] font-bold text-muted">
          {range === "today" ? "Your sales" : range === "7d" ? "Last 7 days" : "Last 30 days"}
        </p>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <b className="text-[32px] font-extrabold leading-none tabular-nums tracking-[-0.03em] text-ink">
            {loading && !data ? "…" : peso(total) || "₱0"}
          </b>
          <span className="text-[13px] font-bold text-muted tabular-nums">
            {cars} {cars === 1 ? "car" : "cars"}
            {avg > 0 ? ` · avg ${peso(avg)}` : ""}
          </span>
        </div>
      </section>

      {data?.week ? (
        <section className={cn(CARD, "mt-3")} aria-label="This week">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-extrabold text-ink">This week</h2>
            <span className="text-[12.5px] font-bold text-muted tabular-nums">
              {data.week.cars} {data.week.cars === 1 ? "car" : "cars"}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {data.week.days.map((d) => {
              const isToday = d.date === todayKey;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => { setRange("today"); setDate(d.date); }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center rounded-[12px] px-1 py-2 text-center transition-colors",
                    isToday ? "bg-ink text-on-ink" : d.date === date && range === "today" ? "bg-[#ECEBE8] text-ink" : "bg-[#F7F6F4] text-ink hover:bg-[#ECEBE8]",
                  )}
                >
                  <span className={cn("text-[10.5px] font-bold", isToday ? "text-white/75" : "text-muted")}>{d.dow}</span>
                  <span className="mt-1 text-[11.5px] font-extrabold tabular-nums">
                    {d.centavos > 0 ? compactPeso(d.centavos) : "–"}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#F0EFEA] pt-2.5 text-[13px] font-bold">
            <span className="text-muted">Week total</span>
            <span className="tabular-nums text-ink">{peso(data.week.totalCentavos) || "₱0"}</span>
          </div>
        </section>
      ) : null}

      <section className={cn(CARD, "mt-3")} aria-label="Completed washes">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-extrabold text-ink">Completed washes</h2>
          <span className="text-[12px] font-bold text-muted">{cars}</span>
        </div>
        {loading && !data ? (
          <p className="mt-3 text-[13px] font-semibold text-muted">Loading…</p>
        ) : !data || data.rows.length === 0 ? (
          <p className="mt-3 rounded-[14px] bg-[#F7F6F4] px-3.5 py-5 text-center text-[13px] font-semibold text-muted">
            No washes recorded in this period yet.
          </p>
        ) : (
          <ul className="mt-2.5 divide-y divide-[#F0EFEA]">
            {data.rows.map((s) => {
              const names = (s.serviceIds ?? []).map((id) => svcMap.get(id)).filter(Boolean).join(" · ");
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <b className="block truncate text-[14px] font-bold text-ink">
                      {s.customerName || names || "Walk-in wash"}
                    </b>
                    <small className="block truncate text-[12px] font-semibold text-muted">
                      {timeOf(s.paidAt)}
                      {names && s.customerName ? ` · ${names}` : ""}
                      {s.vehicleSize ? ` · ${s.vehicleSize}` : ""}
                    </small>
                  </div>
                  <b className="flex-none text-[14.5px] font-extrabold tabular-nums text-ink">
                    {peso(s.amountCentavos) || "₱0"}
                  </b>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <button
        type="button"
        onClick={() => setSub("install")}
        className="mt-3 flex w-full cursor-pointer items-center gap-3 rounded-[20px] border border-[#E7E5E1] bg-white px-4 py-3 text-left shadow-xs hover:bg-[#FAFAF9]"
      >
        <span className="inline-flex size-9 flex-none items-center justify-center rounded-full bg-[#F4F4F2] text-ink">
          <Smartphone size={18} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <b className="block text-[14px] font-bold text-ink">Install app</b>
          <small className="block truncate text-[12px] font-semibold text-muted">Open your staff link from the home screen</small>
        </span>
        <ChevronRight size={18} className="flex-none text-muted" aria-hidden />
      </button>
    </main>
  );
}
