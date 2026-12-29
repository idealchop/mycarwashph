"use client";
import { Button } from "@river-apps/ui";
import { CalendarCheck, Check, ChevronRight, MapPin, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageBack } from "@/components/shop/page-back";
import { api, type RiverPartnerState } from "@/lib/api";
import { useShop } from "@/lib/shop-context";
import { RiverPartnerHero } from "./river-partner-hero";

export function RiverPartnerScreen() {
  const { shop, reload: reloadMe } = useShop();
  const [state, setState] = useState<RiverPartnerState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api<{ data: RiverPartnerState }>("/me/river-partner")
      .then((r) => { if (alive) setState(r.data); })
      .catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, []);

  async function toggle(next: boolean) {
    setBusy(true);
    setError("");
    try {
      const r = await api<{ data: RiverPartnerState }>("/me/river-partner", {
        method: "POST",
        body: { enabled: next },
      });
      setState(r.data);
      reloadMe();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const enabled = state?.enabled ?? Boolean(shop?.riverMobileListed);
  const locations = state?.locations ?? [];
  const primaryName = shop?.name || locations[0]?.name || "Your car wash";

  return (
    <div className="mx-auto w-full max-w-[402px] px-4 pb-10 pt-4 sm:max-w-[640px] lg:max-w-[820px] lg:px-[30px] lg:pt-6">
      <header className="mb-5 flex items-center gap-1 border-b border-line pb-4">
        <PageBack fallback="/account" />
        <div className="min-w-0">
          <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em]">River Partner</h1>
          <p className="mt-1 text-[14px] font-medium text-muted">Connect your car wash with the River Mobile App.</p>
        </div>
      </header>

      <RiverPartnerHero name={primaryName} count={Math.max(locations.length, shop ? 1 : 0)} enabled={enabled} />

      <section className="mt-5 rounded-[22px] border border-[#E7E5E1] bg-white p-5 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)] sm:p-6">
        <h2 className="text-[19px] font-extrabold tracking-[-0.02em] text-ink">Let more customers find your shop</h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-[#57534E]">
          Turn on River Partner to make all of your shop’s locations accessible in the <b className="text-ink">River Mobile App</b>. Customers can find your locations, see your services, and send booking requests.
        </p>

        <div className="mt-5 flex items-center justify-between gap-4 rounded-[18px] border border-[#E7E5E1] bg-[#FAFAF9] p-4">
          <div className="min-w-0">
            <b className="block text-[15px] font-bold text-ink">Enable River Partner</b>
            <span className="mt-0.5 block text-[12.5px] font-medium text-[#57534E]">
              By turning this on, you agree to share your public shop details and all locations with River Mobile.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable River Partner"
            disabled={busy || !shop}
            onClick={() => void toggle(!enabled)}
            className={`relative inline-flex h-8 w-14 flex-none cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${enabled ? "bg-[#059669]" : "bg-[#D4D4D8]"}`}
          >
            <span className={`inline-block size-6 transform rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-7" : "translate-x-1"}`} />
          </button>
        </div>

        {error ? <p role="alert" className="mt-3 text-[13px] font-semibold text-red-700">{error}</p> : null}

        <ul className="mt-5 space-y-2.5 text-[13.5px] font-semibold text-[#44403C]">
          <li className="flex items-center gap-2.5"><MapPin size={17} strokeWidth={1.7} className="text-[#059669]" aria-hidden />All current and future locations</li>
          <li className="flex items-center gap-2.5"><CalendarCheck size={17} strokeWidth={1.7} className="text-[#059669]" aria-hidden />Booking requests from River Mobile</li>
          <li className="flex items-center gap-2.5"><Wallet size={17} strokeWidth={1.7} className="text-[#059669]" aria-hidden />Your shop’s E-wallet in Settings</li>
        </ul>
      </section>

      {locations.length > 0 ? (
        <section className="mt-5 rounded-[22px] border border-[#E7E5E1] bg-white p-5 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)] sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[16px] font-extrabold tracking-[-0.02em] text-ink">Your locations</h2>
            <Link href="/settings/shops" className="inline-flex items-center gap-0.5 text-[13px] font-bold text-ink hover:underline">
              Manage <ChevronRight size={14} aria-hidden />
            </Link>
          </div>
          <ul className="divide-y divide-[#F0EFEA]">
            {locations.map((loc) => (
              <li key={loc.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                <div className="min-w-0">
                  <b className="block truncate text-[14.5px] font-bold text-ink">{loc.name}</b>
                  <span className="block truncate text-[12.5px] font-medium text-muted">
                    {loc.address || (loc.hasPin ? "Map pin set" : "Add a map pin in Edit shop")}
                  </span>
                </div>
                {loc.listed ? (
                  <span className="inline-flex flex-none items-center gap-1 rounded-full bg-[#F0FBF5] px-2.5 py-1 text-[12px] font-semibold text-[#047857]">
                    <Check size={14} strokeWidth={2.4} aria-hidden /> Active
                  </span>
                ) : (
                  <span className="flex-none text-[12px] font-semibold text-muted">Hidden</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-5 px-1 text-[12.5px] font-medium leading-relaxed text-muted">
        You can turn River Partner off at any time. This hides your shops from River Mobile and stops new bookings there. Your own shop QR booking page continues to work.
      </p>

      {enabled ? (
        <div className="mt-4">
          <Button href="/account" variant="secondary" fullWidth>Back to Settings</Button>
        </div>
      ) : null}
    </div>
  );
}
