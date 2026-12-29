"use client";
import { Button, Input } from "@river-apps/ui";
import { Camera, Trash2, UserRound } from "lucide-react";
import { useId, useRef, useState } from "react";
import { BottomSheet } from "@/components/shop/bottom-sheet";
import { api, type Bay, type BayStaffMember } from "@/lib/api";
import { uploadShopPhoto } from "@/lib/shop-photos";
import { BaySales } from "./bay-sales";



export function EditBaySheet({
  shopId,
  bay,
  bays,
  staff,
  onClose,
  onSaved,
}: {
  shopId: string;
  bay: Bay;
  bays: Bay[];
  staff: BayStaffMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const initialStaff = bay.staffId ? staff.find((s) => s.id === bay.staffId) : undefined;
  const [tab, setTab] = useState<"settings" | "sales">("settings");
  const [name, setName] = useState(() => bay.name);
  const [staffId, setStaffId] = useState(() => initialStaff?.id ?? "");
  const [notes, setNotes] = useState(() => bay.notes ?? "");
  const [active, setActive] = useState(() => Boolean(bay.hasCustomer));
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedStaff = staffId ? staff.find((s) => s.id === staffId) : undefined;
  const shownPhoto = photo !== undefined ? photo : (selectedStaff?.photoUrl ?? null);
  const movedFrom = staffId ? bays.find((b) => b.id !== bay.id && b.staffId === staffId) : undefined;

  async function onPickFile(file: File | undefined) {
    if (!file || !selectedStaff) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Use a JPG, PNG, or WebP photo.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError("Photo must be under 3 MB.");
      return;
    }
    setPhotoBusy(true);
    setError("");
    try {
      const url = await uploadShopPhoto(shopId, file, "staff-photos");
      setPhoto(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const trimmedName = name.trim() || bay.name;
      await api(`/businesses/${shopId}/bays/${bay.id}`, {
        method: "PATCH",
        body: {
          name: trimmedName,
          staffId: staffId || null,
          notes: notes.trim() || null,
          hasCustomer: active,
        },
      });
      if (selectedStaff && photo !== undefined) {
        await api(`/businesses/${shopId}/bays/staff/photo`, {
          method: "PATCH",
          body: { staffId: selectedStaff.id, photoUrl: photo },
        });
      }
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api(`/businesses/${shopId}/bays/${bay.id}`, { method: "DELETE" });
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      title="Edit bay"
      subtitle={bay.name}
      onClose={onClose}
      tall
      footer={
        tab === "sales" ? (
          <Button fullWidth variant="secondary" onClick={onClose}>Close</Button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" form={formId} disabled={busy || photoBusy} data-auth="action">
              {busy ? "Saving…" : "Save"}
            </Button>
          </div>
        )
      }
    >
      <div role="tablist" aria-label="Bay sheet" className="mb-4 grid grid-cols-2 gap-1 rounded-[14px] bg-[#F4F4F2] p-1">
        {([["settings", "Settings"], ["sales", "Sales"]] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`cursor-pointer rounded-[10px] py-2 text-[13.5px] font-bold transition-colors ${tab === k ? "bg-white text-ink shadow-[0_1px_2px_rgba(28,25,23,0.08)]" : "text-[#787570] hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "sales" ? (
        <BaySales shopId={shopId} bay={bay} staff={selectedStaff} />
      ) : (
        <form
          id={formId}
          onSubmit={(e) => { e.preventDefault(); void save(); }}
          className="flex flex-col gap-4"
        >
          <div className="flex items-center gap-3.5 rounded-[18px] border border-[#E7E5E1] bg-[#FAFAF9] p-3.5">
            <button
              type="button"
              disabled={!selectedStaff || photoBusy}
              onClick={() => fileRef.current?.click()}
              aria-label={shownPhoto ? "Change staff photo" : "Add staff photo"}
              className="relative inline-flex size-16 flex-none cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#E7E5E1] bg-white text-[#787570] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {shownPhoto ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={shownPhoto} alt="" className="size-full object-cover" />
              ) : (
                <UserRound size={28} strokeWidth={1.6} aria-hidden />
              )}
              <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/55 py-0.5 text-white">
                <Camera size={12} aria-hidden />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void onPickFile(e.target.files?.[0])}
            />
            <div className="min-w-0 flex-1">
              <b className="block text-[14px] font-bold text-ink">Staff photo</b>
              <p className="text-[12.5px] font-medium text-muted">
                {selectedStaff
                  ? (photoBusy ? "Uploading…" : "Shown on this bay card.")
                  : "Assign a staff member first to add a photo."}
              </p>
              {selectedStaff ? (
                <div className="mt-1.5 flex items-center gap-3">
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => fileRef.current?.click()}
                    className="cursor-pointer text-[12.5px] font-bold text-ink hover:underline"
                  >
                    {shownPhoto ? "Change photo" : "Upload photo"}
                  </button>
                  {shownPhoto ? (
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => setPhoto(null)}
                      className="cursor-pointer text-[12.5px] font-semibold text-red-700 hover:underline"
                    >
                      Remove photo
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <Input
            label="Bay name"
            value={name}
            maxLength={40}
            placeholder={bay.name}
            onChange={(e) => setName(e.target.value)}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-ink">Assigned staff</span>
            <select
              value={staffId}
              onChange={(e) => { setStaffId(e.target.value); setPhoto(undefined); }}
              className="h-11 rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-ink"
            >
              <option value="">No staff assigned</option>
              {staff.map((s) => {
                const other = bays.find((b) => b.id !== bay.id && b.staffId === s.id);
                return (
                  <option key={s.id} value={s.id}>
                    {s.name}{other ? ` (${other.name})` : ""}
                  </option>
                );
              })}
            </select>
            {movedFrom ? (
              <p className="text-[12.5px] font-semibold text-amber-700">
                {selectedStaff?.name} is currently on {movedFrom.name}. Saving will move them here.
              </p>
            ) : null}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-ink">
              Notes <span className="font-medium text-muted">(optional)</span>
            </span>
            <textarea
              value={notes}
              maxLength={300}
              rows={2}
              placeholder="Add a note"
              onChange={(e) => setNotes(e.target.value)}
              className="rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 py-2.5 text-[15px] font-medium text-ink outline-none placeholder:text-muted focus:border-ink"
            />
          </label>

          <div className="flex items-center justify-between rounded-[16px] border border-[#E7E5E1] bg-white px-4 py-3">
            <div>
              <b className="block text-[14px] font-bold text-ink">Active</b>
              <span className="text-[12.5px] font-medium text-muted">Mark a vehicle in this bay</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={active}
              aria-label="Bay active"
              onClick={() => setActive((v) => !v)}
              className={`relative inline-flex h-7 w-12 flex-none cursor-pointer items-center rounded-full transition-colors ${active ? "bg-[#059669]" : "bg-[#D4D4D8]"}`}
            >
              <span className={`inline-block size-5 transform rounded-full bg-white shadow transition-transform ${active ? "translate-x-6" : "translate-x-1"}`} />
            </button>
          </div>

          {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}

          <div className="border-t border-[#F0EFEA] pt-3">
            {confirmDelete ? (
              <div className="rounded-[16px] border border-red-200 bg-red-50/70 p-3.5">
                <p className="text-[13px] font-semibold text-red-900">Delete {bay.name}? Staff and past sales won’t be affected.</p>
                <div className="mt-3 flex gap-2">
                  <Button type="button" variant="secondary" size="sm" fullWidth disabled={busy} onClick={() => setConfirmDelete(false)}>
                    Keep bay
                  </Button>
                  <Button type="button" size="sm" fullWidth disabled={busy} onClick={() => void remove()} className="!bg-red-600 !text-white hover:!bg-red-700">
                    Confirm delete
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[13.5px] font-semibold text-red-700 hover:underline"
              >
                <Trash2 size={15} strokeWidth={1.8} aria-hidden /> Delete bay
              </button>
            )}
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
