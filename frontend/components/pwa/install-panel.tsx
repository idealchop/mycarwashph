"use client";
/**
 * Install Mycarwash (Settings › Install app), ported from Barbers.ph. One layout on every phone:
 * big icon, title, stats row (placeholders until real ratings: src/lib/app-stats.ts), three feature lines with 3D icons,
 * full-width "Install the app" and "Rate & send feedback" (Jimboy, 2026-10-20).
 * Android/Chrome/Edge: the browser's own install prompt. iPhone/iPad can't install from a page, so the button
 * dims the screen and points at Safari's Share button ("Tap Share, then Add to Home Screen"); tap anywhere
 * closes it. Opened from the home screen (standalone): Installed, plus a one-time welcome (PwaHost).
 */
import { CheckCircle2, Loader2, Share, SquarePlus, Star, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@river-apps/ui";
import { useAuthGate } from "@/components/auth/auth-gate";
import { displayStats, type FeedbackSummary } from "@/lib/app-stats";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useShop } from "@/lib/shop-context";
import { usePwaInstall } from "@/lib/pwa";

/** art: a small River 3D icon (~30px, Art / RiverIcon from components/river-icon). */
export interface InstallFeature { art: React.ReactNode; text: string }

export function InstallPanel({ features }: { features: InstallFeature[] }) {
  const pwa = usePwaInstall();
  const [guide, setGuide] = useState<null | "ios" | "safari" | "menu">(null);
  const [rating, setRating] = useState(false);
  const fb = useFeedback();
  const stats = displayStats(fb.summary);
  const installed = pwa.state === "installed";
  const { shop } = useShop();
  const showStaff = shop?.role === "owner";

  async function onInstall() {
    if (pwa.platform === "prompt") await pwa.install();
    else setGuide(pwa.platform === "ios-safari" ? "ios" : pwa.platform === "ios-other" ? "safari" : "menu");
  }

  return (
    <div className="flex flex-col items-center px-2 pb-6 pt-6 text-center">
      <div className="flex w-full items-center justify-center rounded-[32px] bg-grey-100 py-9">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-512.png" alt="Mycarwash app icon" width={156} height={156} className="size-[156px] rounded-[36px] shadow-card" />
      </div>
      <h1 className="mt-6 text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em]">{installed ? "Installed!" : "Install Mycarwash"}</h1>
      {installed || pwa.state !== "idle" ? (
        <p className="mt-2 max-w-[320px] text-[14.5px] font-semibold text-muted" aria-live="polite">
          {installed ? "Find Mycarwash on your home screen." : pwa.state === "installing" ? "Installing… this takes a few seconds." : "Not installed. You can try again any time."}
        </p>
      ) : null}

      {stats.real ? <dl className="mt-4 grid w-full grid-cols-2 divide-x divide-line rounded-[16px] bg-surface py-2.5 shadow-card" aria-label="App stats">
        <div><dt className="sr-only">Rating</dt><dd className="flex items-center justify-center gap-1 text-[17px] font-extrabold"><span>{stats.rating}</span><Star size={15} className="fill-current" aria-label="stars" /></dd><dd className="text-[11.5px] font-semibold text-muted">{stats.real ? "Average rating" : "Rating"}</dd></div>
        <div><dt className="sr-only">{stats.countLabel}</dt><dd className="text-[17px] font-extrabold">{stats.count}</dd><dd className="text-[11.5px] font-semibold text-muted">{stats.countLabel}</dd></div>
      </dl> : null}

      {installed ? null : (
        <ul className="mt-4 flex w-full flex-col gap-2.5 text-left">
          {features.map(({ art, text }) => (
            <li key={text} className="flex items-center gap-3 text-[14px] font-semibold">
              <span aria-hidden className="inline-flex size-[30px] flex-none items-center justify-center">{art}</span>
              <span className="min-w-0">{text}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 w-full">
        {installed ? (
          <p className="flex h-12 items-center justify-center gap-2 rounded-pill bg-grey-100 text-[15px] font-bold"><CheckCircle2 size={18} aria-hidden /> Installed</p>
        ) : pwa.state === "installing" ? (
          <Button fullWidth disabled><Loader2 size={18} className="animate-spin" aria-hidden /> Installing…</Button>
        ) : (
          <Button fullWidth onClick={() => void onInstall()}>Install the app</Button>
        )}
      </div>
      {!installed && (pwa.platform === "ios-safari" || pwa.platform === "ios-other") ? <IosSteps safari={pwa.platform === "ios-safari"} /> : null}
      {showStaff ? <Button className="mt-3" fullWidth variant="secondary" href="/settings/shops#staff" leadingIcon={<Users size={18} aria-hidden />}>Share to staff</Button> : null}
      <button type="button" onClick={() => setRating(true)} className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-bold text-muted hover:underline">
        <Star size={14} aria-hidden /> {fb.mine ? `You rated ${fb.mine.rating} ★ · Edit` : "Rate & send feedback"}
      </button>
      {guide ? <InstallHint kind={guide} onClose={() => setGuide(null)} /> : null}
      {rating ? <RateSheet fb={fb} onClose={() => setRating(false)} /> : null}
    </div>
  );
}

type Mine = { rating: number; comment: string } | null;
/** Ratings live under the open shop (GET/POST /businesses/:id/feedback). */
function useFeedback() {
  const { user } = useAuth();
  const { shop } = useShop();
  const shopId = shop?.id;
  const [summary, setSummary] = useState<FeedbackSummary | null>(null);
  const [mine, setMine] = useState<Mine>(null);
  useEffect(() => {
    if (!user || !shopId) return;
    let live = true;
    api<{ data: { summary: FeedbackSummary; mine: Mine } }>(`/businesses/${shopId}/feedback`)
      .then((r) => { if (live) { setSummary(r.data.summary); setMine(r.data.mine); } })
      .catch(() => {});
    return () => { live = false; };
  }, [user, shopId]);
  async function submit(rating: number, comment: string) {
    if (!shopId) throw new Error("Set up your shop first.");
    const r = await api<{ data: { summary: FeedbackSummary } }>(`/businesses/${shopId}/feedback`, { method: "POST", body: { rating, comment } });
    setSummary(r.data.summary); setMine({ rating, comment });
  }
  return { summary, mine, submit, signedIn: !!user, hasShop: !!shopId };
}

function RateSheet({ fb, onClose }: { fb: ReturnType<typeof useFeedback>; onClose: () => void }) {
  const { requireAuth } = useAuthGate();
  const [stars, setStars] = useState(fb.mine?.rating ?? 0);
  const [comment, setComment] = useState(fb.mine?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const needsLogin = !fb.signedIn;

  async function send() {
    if (!stars) { setError("Tap a star to rate."); return; }
    setBusy(true); setError("");
    try { await fb.submit(stars, comment.trim()); setDone(true); }
    catch (e) { setError((e as Error).message || "Couldn't send. Try again."); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-labelledby="rate-title">
      <button type="button" className="absolute inset-0 bg-ink/45" aria-label="Dismiss" onClick={onClose} />
      <div className="relative z-[1] w-full max-w-[440px] rounded-t-[28px] bg-surface px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-5 text-left shadow-card sm:rounded-[28px]">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 inline-flex size-9 items-center justify-center rounded-full bg-grey-100"><X size={18} aria-hidden /></button>
        {done ? (
          <div className="py-4 text-center">
            <CheckCircle2 size={40} className="mx-auto" aria-hidden />
            <h2 id="rate-title" className="mt-3 text-[20px] font-extrabold tracking-[-0.02em]">Thank you!</h2>
            <p className="mt-1 text-[14px] font-semibold text-muted">Your feedback helps us make Mycarwash better.</p>
            <Button className="mt-5" fullWidth onClick={onClose}>Done</Button>
          </div>
        ) : needsLogin ? (
          <>
            <h2 id="rate-title" className="pr-10 text-[20px] font-extrabold tracking-[-0.02em]">Rate Mycarwash</h2>
            <p className="mt-2 text-[14px] font-semibold text-muted">Log in so we know which shop the rating is from.</p>
            <Button className="mt-5" fullWidth onClick={() => requireAuth()}>Sign up or log in</Button>
          </>
        ) : !fb.hasShop ? (
          <>
            <h2 id="rate-title" className="pr-10 text-[20px] font-extrabold tracking-[-0.02em]">Rate Mycarwash</h2>
            <p className="mt-2 text-[14px] font-semibold text-muted">Set up your shop first so we know which shop the rating is from.</p>
            <Button className="mt-5" fullWidth href="/settings/edit">Set up shop</Button>
          </>
        ) : (
          <>
            <h2 id="rate-title" className="pr-10 text-[20px] font-extrabold tracking-[-0.02em]">Rate Mycarwash</h2>
            <div role="radiogroup" aria-label="Rating" className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => setStars(n)} className="inline-flex size-11 items-center justify-center">
                  <Star size={32} strokeWidth={1.75} className={n <= stars ? "fill-ink text-ink" : "text-subtle"} />
                </button>
              ))}
            </div>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={3} placeholder="Tell us what to improve (optional)" aria-label="Feedback"
              className="mt-4 w-full resize-none rounded-[16px] bg-grey-100 px-3.5 py-3 text-[16px] font-semibold outline-none placeholder:text-muted" />
            {error ? <p className="mt-2 text-[13px] font-semibold" role="alert">{error}</p> : null}
            <Button className="mt-4" fullWidth onClick={() => void send()} disabled={busy}>{busy ? "Sending…" : "Submit"}</Button>
          </>
        )}
      </div>
    </div>
  );
}

/** Lightweight pointer overlay. iPhone Safari's Share button sits in the bottom toolbar; iPad's is top right. */
function InstallHint({ kind, onClose }: { kind: "ios" | "safari" | "menu"; onClose: () => void }) {
  const ipad = typeof navigator !== "undefined" && (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  const top = kind !== "ios" || ipad;
  const line = kind === "ios" ? <>Tap <Share size={16} className="mx-0.5 inline align-[-2px]" aria-label="Share" />, then <b>Add to Home Screen</b></>
    : kind === "safari" ? <>Open this page in <b>Safari</b> to install</>
    : <>Open the browser menu, then <b>Install app</b></>;
  return (
    <button type="button" onClick={onClose} aria-label="Close install hint" className="fixed inset-0 z-[80] cursor-default bg-ink/55 text-left">
      <span role="status" className={`absolute flex flex-col items-center gap-2 ${top ? "right-3 top-[max(10px,env(safe-area-inset-top))] flex-col-reverse items-end" : "inset-x-0 bottom-[max(14px,env(safe-area-inset-bottom))]"}`}>
        <span className="rounded-[16px] bg-surface px-4 py-3 text-[14.5px] font-semibold text-ink shadow-card">{line}</span>
        <span aria-hidden className={`text-[34px] leading-none text-surface ${top ? "mr-4 animate-bounce" : "animate-bounce"}`}>{top ? "↑" : "↓"}</span>
      </span>
    </button>
  );
}

/** iPhone/iPad: Safari can't install from a button, so show the two taps with pictures of what to look for. */
function IosSteps({ safari }: { safari: boolean }) {
  return (
    <section aria-label="Install on iPhone" className="mt-5 w-full rounded-card bg-surface p-4 text-left shadow-card">
      <b className="block text-[15px]">On iPhone</b>
      {safari ? null : <p className="mt-1 text-[13px] font-semibold text-[#C2410C]">Open this page in Safari first. Other iPhone browsers can’t add apps.</p>}
      <ol className="mt-3 flex flex-col gap-3">
        <li className="flex items-center gap-3">
          <span className="flex h-14 w-24 flex-none items-center justify-center gap-3 rounded-[12px] bg-grey-100" aria-hidden>
            <span className="text-[16px] text-subtle">‹ ›</span>
            <span className="inline-flex size-8 items-center justify-center rounded-[8px] bg-surface ring-2 ring-[#0A84FF]"><Share size={18} className="text-[#0A84FF]" /></span>
          </span>
          <span className="text-[14px] font-semibold"><b>1.</b> Tap <b>Share</b> in Safari’s bottom bar</span>
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-14 w-24 flex-none items-center justify-between rounded-[12px] bg-grey-100 px-2.5 ring-2 ring-[#0A84FF]" aria-hidden>
            <span className="text-[10.5px] font-bold leading-tight">Add to Home Screen</span>
            <SquarePlus size={18} />
          </span>
          <span className="text-[14px] font-semibold"><b>2.</b> Scroll down, tap <b>Add to Home Screen</b></span>
        </li>
        <li className="flex items-center gap-3">
          <span className="flex h-14 w-24 flex-none items-center justify-end rounded-[12px] bg-grey-100 px-3" aria-hidden>
            <span className="text-[14px] font-bold text-[#0A84FF]">Add</span>
          </span>
          <span className="text-[14px] font-semibold"><b>3.</b> Tap <b>Add</b>. Mycarwash appears on your home screen.</span>
        </li>
      </ol>
    </section>
  );
}
