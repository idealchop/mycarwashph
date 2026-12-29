"use client";
import { hasPaidFeatures } from "@/lib/plan-gating";
import Link from "next/link";
import { AppShell, Button, Sidebar } from "@river-apps/ui";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MycarwashBrand } from "@/components/brand";
import { useShop } from "@/lib/shop-context";
import { RiverIcon } from "@/components/river-icon";
import { activeKeyFor, appNav, staffBlocked } from "./nav";
import { ShopTabBar } from "./shop-tab-bar";

function ShopLocationsPromo() {
  return (
    <div className="relative rounded-card bg-grey-100 px-4 pb-4 pt-[78px]">
      <div className="pointer-events-none absolute inset-x-0 -top-10 flex justify-center">
        <RiverIcon name="home" size={112} className="drop-shadow-[0_6px_8px_rgba(28,25,23,0.12)]" />
      </div>
      <b className="block text-[14.5px]">Shop locations</b>
      <small className="mb-3 mt-0.5 block text-[12.5px] font-semibold text-ink/55">Add or switch your branches</small>
      <Button size="sm" fullWidth href="/settings/shops">Manage locations</Button>
    </div>
  );
}

function LegalLinks() {
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-[12px] font-semibold text-muted">
      <Link href="/terms" className="hover:text-ink hover:underline">Terms</Link>
      <Link href="/privacy" className="hover:text-ink hover:underline">Privacy</Link>
    </div>
  );
}

/** Focused screens hide the bottom nav (forms and the scanner). */
const FOCUS = ["/queue/new", "/settings/edit", "/scan"];

/** Home, Bays, and Settings. Paid shops get the Shop locations card. */
export function ShopShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const { shop } = useShop();
  const paid = hasPaidFeatures(shop);
  const focus = FOCUS.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const active = activeKeyFor(pathname);
  const staff = shop?.role === "staff";
  const blocked = staff && staffBlocked(pathname);
  return (
    <AppShell
      sidebar={
        <Sidebar
          brand={<Link href="/home" aria-label="Mycarwash.ph home"><MycarwashBrand /></Link>}
          items={appNav(active, 26, staff)}
          activeKey={active}
          footer={<div>{paid && !staff ? <ShopLocationsPromo /> : null}<LegalLinks /></div>}
        />
      }
      mobileTabBar={focus ? undefined : <ShopTabBar items={appNav(active, 32, staff)} activeKey={active ?? ""} />}
      mainClassName={focus ? "w-full min-w-0 pb-0" : "w-full min-w-0"}
    >
      {blocked ? <OwnerOnly /> : children}
    </AppShell>
  );
}

/** What staff see on owner-only pages (settings, billing, history). */
function OwnerOnly() {
  return (
    <main className="mx-auto flex max-w-[402px] flex-col items-center px-5 py-16 text-center">
      <RiverIcon name="carwash" size={88} className="mb-3" />
      <h1 className="text-[22px] font-extrabold tracking-[-0.02em]">Owner only</h1>
      <p className="mt-1.5 text-[14px] font-semibold text-muted">Staff run the bays and walk-ins. Settings and billing are for the shop owner.</p>
      <Button className="mt-5" fullWidth href="/queue">Go to Bays</Button>
    </main>
  );
}
