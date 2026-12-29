"use client";

import { Button, Input } from "@river-apps/ui";
import { Check, Copy, Plus, Printer, RotateCcw, Share2, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { PageBack } from "@/components/shop/page-back";
import { LocationPicker } from "@/components/shop/location-picker";
import { BottomSheet } from "@/components/shop/bottom-sheet";
import { QrCode } from "@/components/shop/qr-code";
import { ShareStaffLink } from "@/features/staff/share-invite";
import { api, type ShopLocation } from "@/lib/api";
import { currentShop } from "@/lib/shop";
import { useShop } from "@/lib/shop-context";
import { useLoad } from "@/lib/use-load";

interface StaffLinkRow {
  id: string;
  name: string;
  token: string;
  photoUrl?: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}

const useOrigin = () => useSyncExternalStore(() => () => {}, () => window.location.origin, () => "");

const CARD_CLS =
  "rounded-[22px] border border-[#E7E5E1] bg-white p-4 shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)]";

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric" }) : null;

/** Manage locations (Barbers.ph ShopsScreen): shop cards with Booking QR, inline staff share links, and Add another shop sheet. */
export default function ShopsPage() {
  const router = useRouter();
  const { me, shop, reload } = useShop();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [pin, setPin] = useState<ShopLocation | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [qrShop, setQrShop] = useState<{ id: string; name: string } | null>(null);
  const shops = me?.businesses ?? [];

  useEffect(() => {
    if (shops.length > 0 && window.location.hash === "#staff") {
      document.getElementById("staff")?.scrollIntoView();
    }
  }, [shops.length]);

  async function onAdd() {
    setError("");
    if (!pin) {
      setError("Drop a pin so this shop has an address.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ data: { id: string } }>("/businesses", {
        method: "POST",
        body: { name: name.trim(), address: address.trim() || undefined, location: pin },
      });
      currentShop.set(res.data.id);
      setNote(`${name.trim()} is ready. Its bays, services, and staff links stay on this shop.`);
      setName("");
      setPin(null);
      setAddress("");
      setAdding(false);
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-[402px] px-4 pb-10 pt-4 lg:max-w-[720px] lg:px-[30px] lg:pt-6">
      <header className="mt-1 px-1">
        <div className="flex items-center gap-1">
          <PageBack fallback="/account" />
          <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em]">Manage locations</h1>
        </div>
        <p className="mt-0.5 pl-11 text-[14px] font-semibold text-muted">
          {shops.length > 1
            ? "Each shop has its own QR. Tap Edit shop for its details, pin and staff."
            : "Each shop has its own QR and staff links. Add another shop anytime."}
        </p>
      </header>

      {note ? <p className="mt-3 rounded-[16px] bg-grey-100 px-4 py-3 text-[13.5px] font-semibold">{note}</p> : null}
      {error && !adding ? <p className="mt-3 text-[13.5px] font-semibold text-[#C2410C]">{error}</p> : null}

      {shops.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-3.5">
          {shops.map((b, idx) => {
            const isMain = idx === 0;
            const isOpen = shop?.id === b.id;
            return (
              <li key={b.id} id={isMain ? "staff" : undefined} className={CARD_CLS}>
                <div className="flex items-start gap-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <b className="truncate text-[16.5px] font-extrabold tracking-[-0.015em] text-ink">{b.name}</b>
                      {isMain ? (
                        <span className="inline-flex items-center rounded-full bg-[#F4F4F2] px-2 py-0.5 text-[11px] font-bold text-muted">
                          Main
                        </span>
                      ) : null}
                      {isOpen && shops.length > 1 ? (
                        <span className="inline-flex items-center rounded-full bg-[#F0FBF5] px-2 py-0.5 text-[11px] font-bold text-[#047857]">
                          Open
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[13px] font-medium text-muted">
                      {b.location?.formattedAddress || b.address || "No pin yet"}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isOpen) {
                            currentShop.set(b.id);
                            reload();
                          }
                          router.push("/settings/edit");
                        }}
                        className="inline-flex h-8 cursor-pointer items-center rounded-full px-3.5 text-[12.5px] font-bold text-ink ring-1 ring-ink transition-colors hover:bg-grey-50"
                      >
                        Edit shop
                      </button>
                      {!isOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            currentShop.set(b.id);
                            reload();
                          }}
                          className="inline-flex h-8 cursor-pointer items-center rounded-full bg-[#F4F4F2] px-3.5 text-[12.5px] font-bold text-ink hover:bg-grey-200"
                        >
                          Open
                        </button>
                      ) : null}
                      {b.role === "owner" ? (
                        <button
                          type="button"
                          onClick={() => setRemoving({ id: b.id, name: b.name })}
                          className="inline-flex h-8 cursor-pointer items-center rounded-full px-2.5 text-[12.5px] font-bold text-muted hover:bg-grey-100 hover:text-ink"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <BranchQr shopId={b.id} name={b.name} onOpen={() => setQrShop({ id: b.id, name: b.name })} />
                </div>

                {b.role === "owner" ? <LocationStaffList shopId={b.id} shopName={b.name} /> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={`mt-4 ${CARD_CLS}`}>
          <b className="block text-[16px]">No shops yet</b>
          <p className="mt-1 text-[13.5px] font-medium text-muted">Add your first car wash location to get your Booking QR and staff links.</p>
        </div>
      )}

      <Button
        className="mt-4"
        fullWidth
        variant="secondary"
        leadingIcon={<Plus size={17} strokeWidth={2.2} />}
        data-auth="action"
        onClick={() => {
          setError("");
          setAdding(true);
        }}
      >
        Add another shop
      </Button>

      {adding ? (
        <BottomSheet
          title="Add another shop"
          subtitle="Name it and drop a pin"
          onClose={() => { if (!busy) setAdding(false); }}
          footer={
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => setAdding(false)}>
                Back
              </Button>
              <Button className="flex-1" disabled={busy || name.trim().length < 2} data-auth="action" onClick={() => void onAdd()}>
                {busy ? "Saving…" : "Save"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 pt-1">
            <Input
              label="Shop name"
              placeholder="e.g. Shine Auto Spa Katipunan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
            <LocationPicker
              address={address}
              location={pin}
              disabled={busy}
              onChange={({ address: a, location: loc }) => {
                setAddress(a);
                setPin(loc);
              }}
            />
            {error ? <p className="text-[13.5px] font-semibold text-[#C2410C]" role="alert">{error}</p> : null}
          </div>
        </BottomSheet>
      ) : null}

      {qrShop ? <BookingQrSheet shopId={qrShop.id} name={qrShop.name} onClose={() => setQrShop(null)} /> : null}
      {removing ? (
        <RemoveShopSheet
          shop={removing}
          onClose={() => setRemoving(null)}
          onRemoved={(n) => {
            setRemoving(null);
            setNote(`${n} was removed.`);
            reload();
          }}
        />
      ) : null}
    </div>
  );
}

/** Right-side Booking QR thumbnail on each location card. Tapping opens the printable/shareable QR sheet. */
function BranchQr({ shopId, name, onOpen }: { shopId: string; name: string; onOpen: () => void }) {
  const origin = useOrigin();
  const url = origin ? `${origin}/book?shop=${encodeURIComponent(shopId)}` : "";
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex-none cursor-pointer rounded-[14px] bg-white p-1.5 ring-1 ring-[#E7E5E1] transition-transform hover:-translate-y-0.5"
      aria-label={`Booking QR for ${name}. Open to print or share.`}
    >
      {url ? <QrCode value={url} size={88} label={`Booking QR for ${name}`} /> : <span className="block size-[88px]" />}
    </button>
  );
}

/** Printable / shareable Booking QR sheet for one location. */
function BookingQrSheet({ shopId, name, onClose }: { shopId: string; name: string; onClose: () => void }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const url = origin ? `${origin}/book?shop=${encodeURIComponent(shopId)}` : "";

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  }

  async function share() {
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Book ${name}`, url });
        return;
      } catch { /* cancelled */ }
    }
    await copy();
  }

  return (
    <BottomSheet title="Booking QR" subtitle={name} onClose={onClose}>
      <div className="flex flex-col items-center gap-3 pb-2 text-center">
        <div className="rounded-[22px] border border-[#E7E5E1] bg-white p-4 shadow-sm">
          {url ? <QrCode value={url} size={216} label={`Booking QR for ${name}`} /> : null}
        </div>
        <p className="max-w-[320px] text-[13px] font-medium text-muted">
          Any phone camera opens your booking page. Customers pick services and send a request right to your shop.
        </p>
        {url ? <p className="w-full truncate rounded-[12px] bg-[#F4F4F2] px-3 py-2 font-mono text-[12px] text-ink">{url}</p> : null}
        <div className="flex w-full gap-2 pt-1">
          <Button className="flex-1" leadingIcon={copied ? <Check size={16} aria-hidden /> : <Share2 size={16} aria-hidden />} onClick={() => void share()}>
            {copied ? "Link copied" : "Share link"}
          </Button>
          <Button variant="secondary" leadingIcon={<Copy size={16} aria-hidden />} onClick={() => void copy()}>
            Copy
          </Button>
          <Button variant="secondary" leadingIcon={<Printer size={16} aria-hidden />} onClick={() => window.print()}>
            Print
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}

/** Inline staff list inside each location card: circular avatar, tappable name to manage, compact Share pill, and Add staff sheet. */
function LocationStaffList({ shopId, shopName }: { shopId: string; shopName: string }) {
  const { data, reload } = useLoad(
    async () => (await api<{ data: StaffLinkRow[] }>(`/businesses/${shopId}/staff-links`)).data,
    `loc-staff-${shopId}`,
  );
  const [sharing, setSharing] = useState<StaffLinkRow | null>(null);
  const [manage, setManage] = useState<StaffLinkRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [staffName, setStaffName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function addStaff(e: FormEvent) {
    e.preventDefault();
    if (!staffName.trim()) return setMsg("Enter the staff member’s name.");
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ data: StaffLinkRow }>(`/businesses/${shopId}/staff-links`, {
        method: "POST",
        body: { name: staffName.trim() },
      });
      setStaffName("");
      setAdding(false);
      reload();
      setSharing(r.data);
    } catch (x) {
      setMsg((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(l: StaffLinkRow) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ data: StaffLinkRow }>(`/businesses/${shopId}/staff-links/${l.id}/reset`, { method: "POST" });
      setManage(null);
      reload();
      setSharing(r.data);
    } catch (x) {
      setMsg((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function turnOff(l: StaffLinkRow) {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/businesses/${shopId}/staff-links/${l.id}`, { method: "DELETE" });
      setManage(null);
      reload();
    } catch (x) {
      setMsg((x as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const list = data ?? [];

  return (
    <div className="mt-3.5 border-t border-[#F0EFEA] pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-muted">
          Staff{data ? ` · ${list.length}` : ""}
        </span>
        <button
          type="button"
          onClick={() => { setMsg(null); setAdding(true); }}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-[#F4F4F2] px-2.5 text-[12px] font-bold text-ink hover:bg-grey-200"
        >
          <Plus size={13} strokeWidth={2.4} aria-hidden />
          Add staff
        </button>
      </div>

      {data && list.length === 0 ? (
        <p className="mt-2 text-[12.5px] font-semibold text-muted">No staff links yet. Add staff to share their private bay link.</p>
      ) : list.length > 0 ? (
        <ul className="mt-2.5 grid gap-2">
          {list.map((l) => (
            <li key={l.id} className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setManage(l)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                aria-label={`Manage ${l.name}’s staff link`}
              >
                {l.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={l.photoUrl} alt="" className="size-7 flex-none rounded-full object-cover ring-1 ring-[#E7E5E1]" />
                ) : (
                  <span className="inline-flex size-7 flex-none items-center justify-center rounded-full bg-[#F4F4F2] text-muted" aria-hidden>
                    <UserRound size={15} strokeWidth={1.9} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[13.5px] font-bold text-ink underline decoration-grey-300 underline-offset-[3px]">
                    {l.name}
                  </b>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSharing(l)}
                className="inline-flex h-7 flex-none cursor-pointer items-center gap-1 rounded-full bg-ink px-3 text-[12px] font-bold text-on-ink hover:opacity-90"
              >
                <Share2 size={12} aria-hidden />
                Share
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {adding ? (
        <BottomSheet title="Add staff" subtitle={shopName} onClose={() => { if (!busy) setAdding(false); }}>
          <form onSubmit={addStaff} className="flex flex-col gap-3 pb-2">
            <p className="text-[13px] font-medium text-muted">
              Each staff member gets a private link to start washes, scan customer tickets, and see their own sales. No sign-in needed.
            </p>
            <Input
              label="Staff name"
              placeholder="e.g. Jun"
              maxLength={40}
              value={staffName}
              onChange={(e) => { setStaffName(e.target.value); setMsg(null); }}
              disabled={busy}
            />
            {msg ? <p role="alert" className="text-[13px] font-semibold text-[#C2410C]">{msg}</p> : null}
            <Button type="submit" fullWidth disabled={!staffName.trim() || busy} leadingIcon={<UserPlus size={16} aria-hidden />}>
              {busy ? "Creating link…" : "Create staff link"}
            </Button>
          </form>
        </BottomSheet>
      ) : null}

      {sharing ? (
        <BottomSheet title="Share to staff" subtitle={`${sharing.name} · ${shopName}`} onClose={() => setSharing(null)}>
          <div className="pb-2">
            <ShareStaffLink token={sharing.token} shopName={shopName} name={sharing.name} />
          </div>
        </BottomSheet>
      ) : null}

      {manage ? (
        <BottomSheet
          title={manage.name}
          subtitle={`Staff link · ${manage.lastUsedAt ? `opened ${when(manage.lastUsedAt)}` : "not opened yet"}`}
          onClose={() => setManage(null)}
        >
          <div className="flex flex-col gap-2.5 pb-2">
            {msg ? <p role="alert" className="text-[13px] font-semibold text-[#C2410C]">{msg}</p> : null}
            <Button fullWidth leadingIcon={<Share2 size={16} aria-hidden />} onClick={() => { const cur = manage; setManage(null); setSharing(cur); }}>
              Share staff link
            </Button>
            <Button variant="secondary" fullWidth disabled={busy} leadingIcon={<RotateCcw size={16} aria-hidden />} onClick={() => void reset(manage)}>
              Reset link (old link stops working)
            </Button>
            <Button variant="secondary" fullWidth disabled={busy} onClick={() => void turnOff(manage)}>
              Turn off link
            </Button>
          </div>
        </BottomSheet>
      ) : null}
    </div>
  );
}

/** Remove a shop (Barbers.ph "Remove location"): type the name to confirm. Owner only; the server soft-deletes. */
function RemoveShopSheet({ shop, onClose, onRemoved }: { shop: { id: string; name: string }; onClose: () => void; onRemoved: (name: string) => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = typed.trim().toLowerCase() === shop.name.trim().toLowerCase();
  async function remove() {
    setBusy(true); setError("");
    try { await api(`/businesses/${shop.id}`, { method: "DELETE" }); onRemoved(shop.name); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <BottomSheet title={`Remove ${shop.name}?`} subtitle="Its bays, services and River Mobile listing close for everyone. Records are kept." onClose={onClose}>
      <Input label={`Type “${shop.name}” to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} />
      {error ? <p role="alert" className="mt-2 text-[13px] font-semibold text-[#C2410C]">{error}</p> : null}
      <Button className="mt-4" fullWidth disabled={!ok || busy} onClick={() => void remove()}>{busy ? "Removing…" : "Remove shop"}</Button>
      <Button className="mt-2" fullWidth variant="ghost" onClick={onClose}>Keep it</Button>
    </BottomSheet>
  );
}
