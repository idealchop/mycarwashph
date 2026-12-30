"use client";

import { hasPaidFeatures } from "@/lib/plan-gating";
import { ChevronRight, Download, LogOut, MapPin, Pencil, Star } from "lucide-react";
import { useInstallHidden } from "@/lib/pwa";
import { RiverIcon, iconSrc } from "@/components/river-icon";
import { AppVersion } from "@/components/app-version";
import { NotificationBell } from "@/features/activity/activity-screen";
import { EWalletCard } from "@/features/settings/e-wallet-card";
import { ReviewFeedbackSheet } from "@/features/settings/review-feedback-sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ListItem, Topbar, cn } from "@river-apps/ui";
import { useAuthGate } from "@/components/auth/auth-gate";
import { PageBack } from "@/components/shop/page-back";
import { signOut, useAuth } from "@/lib/auth";
import { setStaffLinkToken } from "@/lib/staff-link";
import { currentShop } from "@/lib/shop";
import { useShop } from "@/lib/shop-context";

const handle = (name: string) => `@${name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 24) || "shop"}`;

const WHITE_CARD =
  "flex h-full flex-col rounded-[22px] border border-[#E7E5E1] bg-white p-5 text-ink shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)]";

/** Settings hub: profile, Location + E-wallet (when River Partner is on), Setup, Log out. */
export function AccountScreen() {
  const { user } = useAuth();
  const { me, shop, reload } = useShop();
  const { requireAuth } = useAuthGate();
  const router = useRouter();
  const [partnerOn, setPartnerOn] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const paid = hasPaidFeatures(shop);
  const place = (shop?.location?.formattedAddress || shop?.address || "").split(",").slice(-2).join(",").trim();
  const shops = me?.businesses ?? [];
  const installed = useInstallHidden();
  const riverPartnerOn = Boolean(shop?.riverMobileListed);

  const links = [
    { href: "/settings/services", art: "carwash" as const, title: "Services", subtitle: "Washes and other services" },
    { href: "/settings/billing", art: "billing" as const, title: "Plan & billing", subtitle: "Partner · Pro ₱499/mo · Lifetime" },
    { href: "/settings/river-partner", art: "bookings" as const, title: "River Partner", subtitle: riverPartnerOn ? "On · Your locations are in the River Mobile App" : "Show all your locations in the River Mobile App" },
    { href: "/settings/install", title: "Install app", subtitle: "Open Mycarwash.ph from your home screen" },
  ];

  if (shop?.role === "staff") {
    return (
      <div className="mx-auto w-full max-w-[402px] px-4 pb-10 pt-4 sm:max-w-[640px] lg:max-w-[820px] lg:px-[30px] lg:pt-6">
        <Topbar leading={<PageBack fallback="/home" />} title="Settings" subtitle="Staff account" />
        <section className={cn(WHITE_CARD, "mt-4")}>
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shop.logoUrl || iconSrc("home", 72)} alt="" className="size-16 rounded-2xl object-cover" />
            <span>
              <b className="block text-[17px] font-extrabold">{shop.name}</b>
              <span className="text-[13px] font-semibold text-muted">
                You’re staff here{user ? ` · ${user.phoneNumber || user.email}` : " · staff link"}
              </span>
            </span>
          </div>
          <p className="mt-3 text-[13.5px] font-medium text-muted">You can take walk-ins and run the bays. Settings and billing are for the owner.</p>
        </section>
        <Card padding="none" className="mt-4 overflow-hidden rounded-[22px] border border-[#E7E5E1]">
          {installed ? (
            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-grey-50"
            >
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-grey-100"><Star size={18} strokeWidth={1.75} /></span>
              <b className="flex-1 text-[15px]">Review &amp; Feedback</b>
              <ChevronRight size={20} className="text-muted" />
            </button>
          ) : (
            <Link href="/settings/install" className="flex items-center gap-3 px-4 py-3.5 hover:bg-grey-50">
              <span className="inline-flex size-9 items-center justify-center rounded-full bg-grey-100"><Download size={18} strokeWidth={1.75} /></span>
              <b className="flex-1 text-[15px]">Install app</b>
              <ChevronRight size={20} className="text-muted" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => { setStaffLinkToken(null); if (user) void signOut(); router.push("/home"); }}
            className="flex w-full cursor-pointer items-center gap-3 border-t border-line px-4 py-3.5 text-left hover:bg-grey-50"
          >
            <span className="inline-flex size-9 items-center justify-center rounded-full bg-grey-100"><LogOut size={18} strokeWidth={1.75} /></span>
            <b className="text-[15px]">Log out</b>
          </button>
        </Card>
        {reviewOpen ? <ReviewFeedbackSheet shopId={shop.id} onClose={() => setReviewOpen(false)} /> : null}
      </div>
    );
  }

  const locationCard = shops.length > 1 ? (
    <section className={WHITE_CARD}>
      <div className="flex items-center gap-2">
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#F4F4F2] text-ink" aria-hidden>
          <MapPin size={16} strokeWidth={1.8} />
        </span>
        <p className="text-[13.5px] font-bold text-muted">Locations</p>
      </div>
      <ul className="mt-3 divide-y divide-[#F0EFEA]">
        {shops.map((b) => {
          const open = shop?.id === b.id;
          return (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => { currentShop.set(b.id); reload(); }}
                aria-pressed={open}
                className="flex w-full cursor-pointer items-center justify-between gap-2 py-2.5 text-left"
              >
                <span className="min-w-0">
                  <b className="block truncate text-[14.5px] font-bold text-ink">{b.name}</b>
                  <small className="block text-[12px] font-semibold capitalize text-muted">{b.plan} · {b.role}</small>
                </span>
                <span className={cn("rounded-full px-2.5 py-0.5 text-[12px] font-bold", open ? "bg-[#F0FBF5] text-[#047857]" : "bg-[#F4F4F2] text-muted")}>
                  {open ? "Open" : "Use"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-4">
        <Button href="/settings/shops" size="md" fullWidth variant="secondary">Manage Locations</Button>
      </div>
    </section>
  ) : (
    <section className={WHITE_CARD}>
      <div className="flex items-center gap-2">
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#F4F4F2] text-ink" aria-hidden>
          <MapPin size={16} strokeWidth={1.8} />
        </span>
        <p className="text-[13.5px] font-bold text-muted">Location</p>
      </div>
      <div className="mt-4">
        <b className="block text-[18px] font-extrabold tracking-[-0.02em] text-ink">{shop?.name || "Your shop"}</b>
        <p className="mt-1 text-[13.5px] font-medium text-muted">
          {place || (shops.length ? "One shop. Add more branches in Manage Locations." : "Your shop’s pin shows on River Maps.")}
        </p>
      </div>
      <div className="mt-auto pt-5">
        <Button href="/settings/shops" size="md" fullWidth variant="secondary">Manage Locations</Button>
      </div>
    </section>
  );

  return (
    <div className="mx-auto w-full max-w-[402px] px-4 pb-10 pt-4 sm:max-w-[640px] lg:max-w-[960px] lg:px-[30px] lg:pt-6">
      <div className="flex items-center justify-between gap-2">
        <Topbar leading={<PageBack fallback="/home" />} title="Settings" subtitle="Your shop on Mycarwash.ph" />
        {user && shop ? <div className="pr-1"><NotificationBell /></div> : null}
      </div>

      <section className={cn(WHITE_CARD, "mt-4")}>
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shop?.logoUrl || iconSrc("home", 72)}
            alt={shop?.name ? `${shop.name} logo` : "Shop"}
            width={72}
            height={72}
            className="size-[72px] flex-none rounded-2xl border border-[#E7E5E1] bg-[#FAFAF9] object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-[19px] font-extrabold leading-[1.2] tracking-[-0.02em]">
                {shop?.name || (user ? "Name your shop" : "Your shop")}
              </h2>
              {riverPartnerOn ? (
                <button
                  type="button"
                  aria-expanded={partnerOn}
                  aria-label="River partner"
                  onClick={() => setPartnerOn((on) => !on)}
                  className="inline-flex size-6 flex-none cursor-pointer items-center justify-center rounded-full bg-[#F0FBF5] text-[#059669]"
                >
                  <svg width={13} height={13} viewBox="0 0 24 24" aria-hidden>
                    <path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8Z" fill="currentColor" />
                  </svg>
                </button>
              ) : null}
            </div>
            {partnerOn ? <p className="text-[12px] font-bold text-[#047857]">River partner</p> : null}
            {shop?.name ? <p className="text-[13px] font-semibold text-muted">{handle(shop.name)}</p> : null}
            <p className="mt-0.5 text-[12.5px] font-semibold text-muted">
              {user ? (shops.length === 1 ? "1 location" : `${shops.length} locations`) : "Sign in to set up your shop"}
            </p>
          </div>
          {user ? (
            <Button href="/settings/edit" size="xs" leadingIcon={<Pencil size={14} strokeWidth={1.75} />}>
              {shop ? "Update shop" : "Set up shop"}
            </Button>
          ) : (
            <Button size="xs" onClick={() => requireAuth()}>Sign in</Button>
          )}
        </div>
        <div className="mt-3.5 border-t border-[#F0EFEA] pt-3 text-[13px] font-medium text-muted">
          <p>{paid ? "Walk-ins, bays, staff links, and the shop QR." : "Unlimited River customers, Scan to verify, and up to 10 of your own walk-ins a day."}</p>
          {place ? (
            <p className="mt-1 inline-flex items-center gap-1 text-ink">
              <MapPin size={14} strokeWidth={1.75} aria-hidden />{place}
            </p>
          ) : null}
        </div>
      </section>

      {reviewOpen ? <ReviewFeedbackSheet shopId={shop?.id} onClose={() => setReviewOpen(false)} /> : null}

      <div className="mt-4">
        {riverPartnerOn && shop ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {locationCard}
            <EWalletCard shopId={shop.id} />
          </div>
        ) : (
          locationCard
        )}
      </div>

      <div className="mt-4 flex flex-col gap-4">
        <Card padding="none" className="overflow-hidden rounded-[22px] border border-[#E7E5E1] bg-white px-3.5 py-1.5 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04)]">
          <b className="block px-1 pt-3 text-[16px]">Setup</b>
          <ul className="mt-1">
            {links.map((it) => (
              <li key={it.href}>
                {it.href === "/settings/install" && installed ? (
                  <button
                    type="button"
                    onClick={() => setReviewOpen(true)}
                    aria-haspopup="dialog"
                    className="block w-full cursor-pointer rounded-tile text-left hover:bg-[#FAFAF9]"
                  >
                    <ListItem
                      variant="row"
                      className="py-2"
                      leading={<span className="inline-flex size-10 items-center justify-center rounded-tile bg-grey-100"><Star size={20} strokeWidth={1.75} aria-hidden /></span>}
                      title="Review & Feedback"
                      subtitle="Rate Mycarwash.ph and share your feedback"
                      trailing={<ChevronRight size={20} strokeWidth={1.75} className="text-subtle" />}
                    />
                  </button>
                ) : (
                  <Link href={it.href} className="block rounded-tile hover:bg-[#FAFAF9]">
                    <ListItem
                      variant="row"
                      className="py-2"
                      leading={it.art ? <RiverIcon name={it.art} size={40} /> : <span className="inline-flex size-10 items-center justify-center rounded-tile bg-grey-100 text-ink"><Download size={20} strokeWidth={1.75} aria-hidden /></span>}
                      title={it.title}
                      subtitle={it.subtitle}
                      trailing={<ChevronRight size={20} strokeWidth={1.75} className="text-subtle" />}
                    />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>

        {user ? (
          <button
            type="button"
            onClick={() => { void signOut().then(() => router.push("/home")); }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-[22px] border border-[#E7E5E1] bg-white px-4 py-3.5 text-left shadow-[0_1px_1px_rgba(28,25,23,0.03)] hover:bg-[#FAFAF9]"
          >
            <span className="inline-flex size-10 items-center justify-center rounded-full bg-[#F4F4F2]"><LogOut size={18} strokeWidth={1.75} /></span>
            <span>
              <b className="block text-[15px] font-bold">Log out</b>
              <small className="text-[12.5px] font-semibold text-muted">{user.email || user.phoneNumber || "Signed in"}</small>
            </span>
          </button>
        ) : null}
      </div>

      <p className="mt-6 text-center text-[12.5px] font-semibold text-muted">
        <Link href="/terms" className="hover:text-ink hover:underline">Terms of Service</Link>
        <span aria-hidden> · </span>
        <Link href="/privacy" className="hover:text-ink hover:underline">Privacy Policy</Link>
        <span aria-hidden> · </span>
        <Link href="/settings/map-credits" className="hover:text-ink hover:underline">Map credits</Link>
      </p>
      <AppVersion className="mt-2 text-center" />
    </div>
  );
}
