"use client";

import { ChevronRight, Plus, ScanLine, User } from "lucide-react";
import { Avatar, Button, Card, CardHeader, HeroBanner, SearchInput, SectionHeader, StatCard, Topbar } from "@river-apps/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthGate } from "@/components/auth/auth-gate";
import { PageBack } from "@/components/shop/page-back";
import { ShopSwitcher } from "@/components/shop/shop-switcher";
import { HeroArt } from "./hero-art";
import { CompanionCard } from "@/features/companion/companion-card";
import { WeeklySalesCard } from "@/features/sales/weekly-sales-card";
import { RiverIcon, iconSrc, type CarwashIcon } from "@/components/river-icon";
import { useAuth } from "@/lib/auth";
import { greeting as greetingFor, peso } from "@/lib/format";
import { useShop } from "@/lib/shop-context";
import { figures, useToday, type Job } from "@/lib/today";
import { ONLINE_BOOKING_GRID, OnlineBookingCard } from "@/components/bookings/online-booking-card";

const linkCls = "text-[14px] font-bold underline decoration-grey-300 underline-offset-[3px]";
const QR_SM = "relative size-8 rounded-pill p-0 after:absolute after:-inset-1.5 after:content-['']";
const PILL = "relative h-8 gap-1 rounded-pill px-2.5 text-[12px] after:absolute after:inset-x-0 after:-inset-y-1.5 after:content-['']";

function shortPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("63") ? `0${digits.slice(2)}` : digits;
  return local.length > 7 ? `${local.slice(0, 4)}•••${local.slice(-3)}` : phone;
}

function Bookings({ rows, loading, max, shopId, onChanged, desktop = false }: {
  rows: Job[]; loading: boolean; max: number; shopId?: string; onChanged: () => void; desktop?: boolean;
}) {
  if (loading && rows.length === 0) {
    return (
      <div role="status" aria-label="Loading bookings" className="flex flex-col gap-3">
        <span className="h-[116px] animate-pulse rounded-[22px] bg-grey-100" />
        <span className="h-[116px] animate-pulse rounded-[22px] bg-grey-100" />
      </div>
    );
  }
  const shown = rows.slice(0, max);
  const more = rows.length - shown.length;
  return (
    <div className="flex flex-col gap-3">
      {shown.length === 0 ? (
        <p className="rounded-[22px] border border-[#E7E5E1] bg-white px-4 py-6 text-center text-[14px] font-semibold text-muted">
          No bookings yet. When customers book you on River Mobile, they’ll show up here.
        </p>
      ) : (
        <div className={desktop ? ONLINE_BOOKING_GRID : "grid grid-cols-1 gap-3"}>
          {shown.map((row) => <OnlineBookingCard key={row.id} job={row} shopId={shopId} onChanged={onChanged} />)}
        </div>
      )}
      {more > 0 ? <Link href="/queue?channel=online" className="self-center py-2 text-[13.5px] font-bold text-ink hover:underline">See {more} more</Link> : null}
    </div>
  );
}

/** Home mirrors Barbers.ph: greeting, today hero, three stats, bookings to accept. */
export function HomeScreen() {
  const { user } = useAuth();
  const { shop, signedIn, loading } = useShop();
  const { requireAuth } = useAuthGate();
  const today = useToday(shop);
  const greeting = greetingFor();
  const fig = figures(today.jobs, today.summary);
  // Staff view (Barbers.ph): queue + walk-ins only, no sales totals, settings or billing.
  const staff = shop?.role === "staff";
  const fresh = today.jobs.filter((j) => j.status === "requested");
  const aside = !today.ready ? "" : fresh.length ? `${fresh.length} new` : "Live";
  const todayTitle = staff ? `Today: ${fig.cars} ${fig.cars === 1 ? "car" : "cars"}` : `Today: ${peso(fig.sales) || "₱0"}`;
  // Phone sign-ins have no name: greet with the shop instead (Barbers.ph 7c64812).
  const realName = user?.displayName && !/^[+\d]/.test(user.displayName) ? user.displayName : "";
  const owner = realName ? (realName.split(" ")[0] || realName) : (user ? shop?.name ?? "" : "");
  const shopName = shop?.name || (signedIn ? "your shop" : "Mycarwash.ph");
  const contact = user ? shortPhone(user.phoneNumber || shop?.phoneE164 || "") || user.email || "" : "";
  const needsSetup = signedIn && !loading && !shop;
  const area = (shop?.location?.formattedAddress || shop?.address || "").split(",").slice(-2).join(",").trim();
  const dayLabel = new Date().toLocaleDateString("en-US", { timeZone: "Asia/Manila", weekday: "long", month: "short", day: "numeric" });

  return (
    <>
      <div className="mx-auto w-full max-w-[402px] pb-4 lg:hidden">
        <header className="px-4 pt-1">
          <div className="flex h-16 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center">
              {user || staff ? (
                <div className="flex min-h-11 min-w-0 items-center gap-2 py-1 pl-1 pr-1.5">
                  <Link href="/account" aria-label="My Account" className="flex-none">
                    {/* eslint-disable-next-line @next/next/no-img-element -- shop logo or the carwash 3D home icon */}
                    <img src={shop?.logoUrl || iconSrc("home", 36)} alt="" width={36} height={36} className={`size-9 rounded-[11px] ${shop?.logoUrl ? "object-cover ring-1 ring-line" : "bg-grey-50 object-contain p-0.5"}`} />
                  </Link>
                  <span className="flex min-w-0 flex-col leading-[1.2]">
                    <Link href="/account" className="max-w-[170px] truncate text-[14px] font-extrabold tracking-[-0.01em]">{shopName}</Link>
                    {/* Location dropdown (Barbers.ph): opens "Choose location"; falls back to the area */}
                    <ShopSwitcher className="max-w-[170px] text-[11.5px] font-semibold text-muted" fallback={<span className="max-w-[170px] truncate text-[11.5px] font-semibold text-muted">{area || contact || "Your shop"}</span>} />
                  </span>
                </div>
              ) : (
                <button type="button" onClick={() => requireAuth()} className="flex min-h-11 items-center gap-2 rounded-[14px] py-1 pl-1 pr-1.5 text-left">
                  <span aria-hidden className="inline-flex size-9 flex-none items-center justify-center rounded-full bg-grey-100 text-ink"><User size={18} strokeWidth={2.2} /></span>
                  <span className="flex min-w-0 flex-col leading-[1.2]">
                    <span className="text-[13px] font-bold">Sign up or log in</span>
                    <span className="text-[11px] font-medium text-muted">Save your shop</span>
                  </span>
                </button>
              )}
            </div>
            {staff ? <span className="inline-flex h-8 flex-none items-center rounded-pill bg-grey-100 px-3 text-[12.5px] font-bold">Staff</span> : null}
          </div>
        </header>
        <section className="relative isolate mx-4 mt-3 flex h-[150px] items-center overflow-hidden rounded-banner bg-black px-4 text-on-ink">
          <HeroArt className="w-[78%]" fade={45} />
          {/* keeps the text readable where the art starts */}
          <i aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[62%] bg-gradient-to-r from-black from-45% to-transparent" />
          <div className="relative z-10 min-w-0 flex-1">
            <p className="truncate text-[12px] leading-4">
              <span className="font-medium text-on-ink-muted">{greeting}, </span>
              <span className="font-semibold text-on-ink/90">{shopName}</span>
            </p>
            <h2 className="mt-1 text-[18px] font-extrabold leading-[1.15] tracking-[-0.025em]">{todayTitle}</h2>
            <p className="mt-0.5 text-[12.5px] font-medium text-on-ink-muted">{fig.cars} cars · {fig.inBay} in bay</p>
            <div className="mt-2.5 flex flex-nowrap items-center gap-1.5">
              <Button href="/queue/new" variant="white" size="sm" className={PILL} leadingIcon={<Plus size={14} strokeWidth={2} />}>Walk-in</Button>
              <Button href="/scan" variant="ghost-inverse" size="sm" aria-label="Scan QR" title="Scan QR" className={QR_SM}><ScanLine size={16} strokeWidth={1.9} aria-hidden /></Button>
            </div>
          </div>
        </section>
        <div className="mx-4 mt-3 grid grid-cols-3 gap-3">
          <Link href="/queue?tab=done" aria-label="Cars today" className="block min-w-0 rounded-card"><StatCard className="min-w-0 overflow-hidden px-3 pb-3" label="Cars" value={<FitValue full={String(fig.cars)} compact={compactCount(fig.cars)} />} /></Link>
          <Link href="/queue" aria-label="Online bookings to accept" className="block min-w-0 rounded-card"><StatCard className="min-w-0 overflow-hidden px-3 pb-3" label="Online" value={<FitValue full={String(fig.toAccept)} compact={compactCount(fig.toAccept)} />} /></Link>
          {staff ? <Link href="/queue" aria-label="Cars in bay" className="block min-w-0 rounded-card"><StatCard className="min-w-0 overflow-hidden px-3 pb-3" label="In bay" value={String(fig.inBay)} /></Link>
            : <Link href="/queue" aria-label="Unpaid today" className="block min-w-0 rounded-card"><StatCard className="min-w-0 overflow-hidden px-3 pb-3" label="Unpaid" value={<FitValue full={peso(fig.unpaid) || "₱0"} compact={compactPeso(fig.unpaid)} />} /></Link>}
        </div>
        {staff ? null : <>
        <WeeklySalesCard className="mx-4 mt-3" summary={today.summary} unpaid={fig.unpaid} loading={signedIn && !today.ready} />
        {needsSetup ? <SetupCard className="mx-4 mt-3" /> : null}
        <CompanionCard className="mx-4 mt-3" />
        <HomeShortcuts className="mx-4 mt-3" />
        </>}
        <SectionHeader className="px-5 pb-1 pt-4" title="Bookings to accept" aside={aside} />
        
        <div className="mx-4"><Bookings rows={fresh} loading={!today.ready} max={4} shopId={shop?.id} onChanged={today.reload} /></div>
      </div>

      <div className="mx-auto hidden w-full max-w-[1120px] px-4 pb-6 pt-4 lg:block lg:px-[30px] lg:pt-6">
        <DesktopBar name={shopName} owner={owner} greeting={greeting} dayLabel={dayLabel} photoUrl={user?.photoURL ?? undefined} onSignIn={user || staff ? undefined : () => requireAuth()} />
        {needsSetup ? <SetupCard className="mt-5" /> : null}
        <div className="mt-5 grid gap-5">
          <HeroBanner
            className="xl:min-h-[234px]"
            size="lg"
            eyebrow={`Today · ${dayLabel}`}
            title={`${todayTitle} · ${fig.cars} cars`}
            titleSize="lg"
            description={`${fig.inBay} in bay`}
            contentWidth={460}
            actions={
              <div className="flex flex-nowrap items-center gap-2.5">
                <Button href="/queue/new" variant="white" size="md" leadingIcon={<Plus size={18} strokeWidth={1.9} />}>Walk-in</Button>
                <Button href="/scan" variant="ghost-inverse" size="md" leadingIcon={<ScanLine size={18} strokeWidth={1.75} />}>Scan QR</Button>
              </div>
            }
            tone="black"
            illustration={<HeroArt className="w-full" fade={32} />}
            illustrationClassName="inset-y-0 right-0 w-[60%] max-w-[480px]"
          />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-5">
          <Link href="/queue?tab=done" aria-label="Cars today" className="block min-w-0 rounded-card"><StatCard className="pb-3" label="Cars" value={String(fig.cars)} /></Link>
          <Link href="/queue" aria-label="Online bookings to accept" className="block min-w-0 rounded-card"><StatCard className="pb-3" label="Online" value={String(fig.toAccept)} /></Link>
          {staff ? <Link href="/queue" aria-label="Cars in bay" className="block min-w-0 rounded-card"><StatCard className="pb-3" label="In bay" value={String(fig.inBay)} /></Link> : <Link href="/queue" aria-label="Unpaid today" className="block min-w-0 rounded-card"><StatCard className="pb-3" label="Unpaid" value={peso(fig.unpaid) || "₱0"} /></Link>}
        </div>
        {staff ? null : <>
        <WeeklySalesCard className="mt-5" summary={today.summary} unpaid={fig.unpaid} loading={signedIn && !today.ready} />
        <CompanionCard className="mt-5" />
        <HomeShortcuts className="mt-5" />
        </>}
        <Card padding="none" className="mt-5 px-[18px] pb-4 pt-4">
          <CardHeader className="mb-3" title="Bookings to accept" subtitle={aside} action={<Link href="/queue?channel=online" className={linkCls}>All bookings</Link>} />
          
          <Bookings rows={fresh} loading={!today.ready} max={6} desktop shopId={shop?.id} onChanged={today.reload} />
        </Card>
      </div>
    </>
  );
}

function SetupCard({ className }: { className?: string }) {
  return (
    <Card padding="none" className={`flex items-center justify-between gap-3 px-4 py-3.5 ${className ?? ""}`}>
      <span className="min-w-0">
        <b className="block text-[14.5px]">Set up your shop</b>
        <small className="text-[12.5px] font-semibold text-muted">Add the name, map pin, bays and prices so customers can book.</small>
      </span>
      <Button href="/settings/edit" size="sm" className="flex-none">Set up</Button>
    </Card>
  );
}

function DesktopBar({ name, owner, greeting, dayLabel, photoUrl, onSignIn }: { name: string; owner: string; greeting: string; dayLabel: string; photoUrl?: string; onSignIn?: () => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  return (
    <Topbar
      className="px-1"
      leading={<PageBack fallback="/home" />}
      title={owner ? `${greeting}, ${owner}` : greeting}
      subtitle={<span className="inline-flex max-w-full items-center gap-1">{dayLabel} · <ShopSwitcher className="text-ink" fallback={name} /></span>}
      actions={
        <>
          <form className="hidden xl:flex" onSubmit={(e) => { e.preventDefault(); router.push(search.trim() ? `/scan?code=${encodeURIComponent(search.trim())}` : "/scan"); }}>
            <SearchInput className="w-[300px]" placeholder="Find a booking code, e.g. MCW1…" label="Find a booking" value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>
          {onSignIn ? (
            <Button size="sm" onClick={onSignIn}>Sign in</Button>
          ) : (
            <Link href="/account" aria-label="Account" className="rounded-full">
              <Avatar name={owner || "Me"} src={photoUrl} preset="sky" size={44} decorative={false} />
            </Link>
          )}
        </>
      }
    />
  );
}

/** Shortcuts under the Companion card (Barbers.ph HomeShortcuts). */
function HomeShortcuts({ className = "" }: { className?: string }) {
  const items: { href: string; icon: CarwashIcon; title: string; sub: string }[] = [
    { href: "/settings/shops", icon: "home", title: "Manage shops", sub: "Locations, bays, staff" },
    { href: "/settings/services", icon: "carwash", title: "Services", sub: "Washes and prices" },
  ];
  return (
    <nav aria-label="Shortcuts" className={`grid grid-cols-2 gap-3 ${className}`}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="relative flex min-w-0 flex-col items-start rounded-card bg-surface px-3.5 pb-3 pt-3 shadow-card active:scale-[0.99]">
          <RiverIcon name={it.icon} size={44} />
          <b className="mt-2 block w-full truncate text-[15px] tracking-[-0.01em]">{it.title}</b>
          <small className="block w-full truncate text-[12px] font-semibold text-muted">{it.sub}</small>
          <ChevronRight size={16} className="absolute right-3 top-3.5 text-subtle" aria-hidden />
        </Link>
      ))}
    </nav>
  );
}

function compactNum(n: number) {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${+(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}
function compactCount(n: number) { return n >= 10_000 ? compactNum(n) : String(n); }
function compactPeso(centavos: number) { return `₱${compactNum(centavos / 100)}`; }

/** Phone stat value that never overflows its card: shrinks by length, then switches to compact (₱22.8k). */
function FitValue({ full, compact }: { full: string; compact: string }) {
  const text = full.length > 8 ? compact : full;
  const size = text.length <= 5 ? "text-[20px]" : text.length <= 7 ? "text-[17px]" : "text-[15px]";
  return <span title={full} aria-label={full} className={`block max-w-full truncate tabular-nums ${size}`}>{text}</span>;
}
