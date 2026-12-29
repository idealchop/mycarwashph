"use client";
import { Button } from "@river-apps/ui";
import { CheckCircle2, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { BottomSheet } from "@/components/shop/bottom-sheet";
import { api } from "@/lib/api";

type Mine = { rating: number; comment: string } | null;

export function ReviewFeedbackSheet({ shopId, onClose }: { shopId?: string; onClose: () => void }) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shopId) return;
    let alive = true;
    api<{ data: { mine: Mine } }>(`/businesses/${shopId}/feedback`)
      .then((r) => {
        if (!alive || !r.data.mine) return;
        setStars(r.data.mine.rating);
        setComment(r.data.mine.comment);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [shopId]);

  async function submit() {
    if (!shopId || stars < 1) return;
    setBusy(true);
    setError("");
    try {
      await api(`/businesses/${shopId}/feedback`, {
        method: "POST",
        body: { rating: stars, comment: comment.trim() },
      });
      setDone(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      title="Review & Feedback"
      subtitle="Rate Mycarwash.ph and tell us what to improve"
      onClose={onClose}
      footer={
        done ? (
          <Button fullWidth onClick={onClose}>Done</Button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button disabled={busy || stars < 1 || !shopId} onClick={() => void submit()}>
              {busy ? "Sending…" : "Send feedback"}
            </Button>
          </div>
        )
      }
    >
      {done ? (
        <div className="flex flex-col items-center py-6 text-center">
          <CheckCircle2 size={44} className="text-[#059669]" aria-hidden />
          <b className="mt-3 text-[17px] font-extrabold text-ink">Thank you for your feedback!</b>
          <p className="mt-1 text-[13.5px] font-medium text-muted">You can update your rating anytime from Settings.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div role="radiogroup" aria-label="Rating" className="flex justify-center gap-2 py-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={stars === n}
                aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                onClick={() => setStars(n)}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-105 active:scale-95"
              >
                <Star
                  size={30}
                  className={n <= stars ? "fill-amber-400 text-amber-400" : "text-[#D4D4D8]"}
                  strokeWidth={1.7}
                />
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Tell us what you like or what we should improve (optional)"
            aria-label="Feedback comment"
            className="w-full rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 py-2.5 text-[15px] font-medium text-ink outline-none placeholder:text-muted focus:border-ink"
          />
          {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}
        </div>
      )}
    </BottomSheet>
  );
}
