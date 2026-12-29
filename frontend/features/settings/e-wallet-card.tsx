"use client";
import { Button, Input } from "@river-apps/ui";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { BottomSheet } from "@/components/shop/bottom-sheet";
import { api, type EWalletView, type WalletMethod, type WalletTransaction } from "@/lib/api";
import { peso } from "@/lib/format";

type SheetKind = "withdraw" | "load" | "history";
const METHODS: WalletMethod[] = ["GCash", "Maya", "Bank transfer"];
const LOAD_PRESETS = [500, 1000, 2000, 5000];
const WITHDRAW_PRESETS = [500, 1000, 2500, 5000];

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function EWalletCard({ shopId }: { shopId: string }) {
  const [wallet, setWallet] = useState<EWalletView | null>(null);
  const [sheet, setSheet] = useState<SheetKind | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ data: EWalletView }>(`/businesses/${shopId}/e-wallet`)
      .then((r) => { if (alive) setWallet(r.data); })
      .catch(() => {});
    return () => { alive = false; };
  }, [shopId]);

  const available = wallet?.availableCentavos ?? 0;
  const pending = wallet?.pendingCount ?? 0;

  return (
    <>
      <section
        aria-label="E-wallet"
        className="flex h-full flex-col rounded-[22px] border border-[#E7E5E1] bg-white p-5 text-ink shadow-[0_1px_1px_rgba(28,25,23,0.03),0_2px_4px_-1px_rgba(28,25,23,0.04),0_12px_24px_-12px_rgba(28,25,23,0.10)]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[#F4F4F2] text-ink" aria-hidden>
              <Wallet size={16} strokeWidth={1.8} />
            </span>
            <p className="text-[13.5px] font-bold text-muted">E-wallet</p>
          </div>
          <button
            type="button"
            onClick={() => setSheet("history")}
            className="cursor-pointer text-[13px] font-bold text-ink hover:underline"
          >
            History
          </button>
        </div>

        <div className="mt-4">
          <p className="text-[12.5px] font-semibold text-muted">Available balance</p>
          <b className="mt-1 block text-[30px] font-extrabold leading-none tabular-nums tracking-[-0.03em] text-ink">
            {peso(available) || "₱0"}
          </b>
          <p className="mt-1.5 text-[12.5px] font-medium text-muted">
            {pending > 0 ? `${pending} pending ${pending === 1 ? "request" : "requests"}` : "River Mobile payouts and shop funds"}
          </p>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2.5 pt-5">
          <Button
            size="md"
            variant="secondary"
            fullWidth
            leadingIcon={<ArrowUpRight size={16} aria-hidden />}
            onClick={() => setSheet("withdraw")}
          >
            Withdraw
          </Button>
          <Button
            size="md"
            fullWidth
            leadingIcon={<ArrowDownLeft size={16} aria-hidden />}
            onClick={() => setSheet("load")}
          >
            Load
          </Button>
        </div>
      </section>

      {sheet === "withdraw" ? (
        <WithdrawSheet
          shopId={shopId}
          wallet={wallet}
          onUpdated={setWallet}
          onClose={() => setSheet(null)}
          onHistory={() => setSheet("history")}
        />
      ) : null}
      {sheet === "load" ? (
        <LoadSheet
          shopId={shopId}
          wallet={wallet}
          onUpdated={setWallet}
          onClose={() => setSheet(null)}
          onHistory={() => setSheet("history")}
        />
      ) : null}
      {sheet === "history" ? (
        <WalletHistorySheet
          shopId={shopId}
          wallet={wallet}
          onUpdated={setWallet}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

function SavedRequest({
  type,
  amountCentavos,
  method,
  onClose,
  onHistory,
}: {
  type: "load" | "withdraw";
  amountCentavos: number;
  method: WalletMethod;
  onClose: () => void;
  onHistory: () => void;
}) {
  return (
    <BottomSheet
      title={type === "withdraw" ? "Withdrawal requested" : "Load requested"}
      onClose={onClose}
      footer={<Button fullWidth onClick={onClose}>Done</Button>}
    >
      <div className="rounded-[18px] border border-[#CDEBD9] bg-[#F0FBF5] p-4 text-center">
        <b className="block text-[24px] font-extrabold tabular-nums text-[#047857]">{peso(amountCentavos)}</b>
        <p className="mt-1 text-[13.5px] font-semibold text-[#065F46]">Pending · {method}</p>
      </div>
      <p className="mt-3 text-center text-[13px] font-medium text-muted">
        Your request has been saved. You can track or cancel it anytime in History.
      </p>
      <div className="mt-3 text-center">
        <button type="button" onClick={onHistory} className="cursor-pointer text-[13.5px] font-bold text-ink hover:underline">
          View history
        </button>
      </div>
    </BottomSheet>
  );
}

function WithdrawSheet({
  shopId,
  wallet,
  onUpdated,
  onClose,
  onHistory,
}: {
  shopId: string;
  wallet: EWalletView | null;
  onUpdated: (w: EWalletView) => void;
  onClose: () => void;
  onHistory: () => void;
}) {
  const amountId = useId();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<WalletMethod>("GCash");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number | null>(null);

  const available = wallet?.availableCentavos ?? 0;

  if (saved !== null) {
    return <SavedRequest type="withdraw" amountCentavos={saved} method={method} onClose={onClose} onHistory={onHistory} />;
  }

  async function submit() {
    const centavos = Math.round(Number(amount.replace(/,/g, "")) * 100);
    if (!Number.isFinite(centavos) || centavos < 10_000) {
      setError("Enter at least ₱100.");
      return;
    }
    if (centavos > available) {
      setError("Amount exceeds your available balance.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ data: { wallet: EWalletView } }>(`/businesses/${shopId}/e-wallet/withdraw`, {
        method: "POST",
        body: {
          amountCentavos: centavos,
          method,
          accountName: accountName.trim(),
          accountNumber: accountNumber.trim(),
          bankName: method === "Bank transfer" ? bankName.trim() : null,
        },
      });
      onUpdated(r.data.wallet);
      setSaved(centavos);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      title="Withdraw"
      subtitle="Send funds from your shop’s E-wallet"
      onClose={onClose}
      tall
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy || available <= 0}>
            {busy ? "Saving…" : "Request withdrawal"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded-[16px] border border-[#E7E5E1] bg-[#FAFAF9] px-4 py-3">
          <span>
            <span className="block text-[12px] font-semibold text-muted">Available to withdraw</span>
            <b className="text-[19px] font-extrabold tabular-nums text-ink">{peso(available) || "₱0"}</b>
          </span>
          {available > 0 ? (
            <button
              type="button"
              onClick={() => { setAmount(String(available / 100)); setError(""); }}
              className="cursor-pointer rounded-full border border-[#E7E5E1] bg-white px-3 py-1 text-[12.5px] font-bold text-ink hover:bg-[#F4F4F2]"
            >
              Use all
            </button>
          ) : null}
        </div>

        {available <= 0 ? (
          <p className="text-[13px] font-medium text-muted">You don’t have any available balance to withdraw yet.</p>
        ) : null}

        <div>
          <label htmlFor={amountId} className="mb-1.5 block text-[13px] font-bold text-ink">Withdrawal amount</label>
          <div className="flex h-12 items-center rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 focus-within:border-ink">
            <span className="mr-1.5 text-[18px] font-bold text-muted">₱</span>
            <input
              id={amountId}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              maxLength={10}
              onChange={(e) => { setAmount(e.target.value); setError(""); }}
              className="w-full bg-transparent text-[18px] font-bold tabular-nums text-ink outline-none"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Withdrawal amount presets">
            {WITHDRAW_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setAmount(String(p)); setError(""); }}
                className="cursor-pointer rounded-full border border-[#E7E5E1] bg-white px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-[#FAFAF9]"
              >
                ₱{p.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-bold text-ink">Payout destination</legend>
          <div role="radiogroup" aria-label="Payout destination" className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={method === m}
                onClick={() => { setMethod(m); setError(""); }}
                className={`cursor-pointer rounded-[12px] border py-2.5 text-[13px] font-bold transition-colors ${method === m ? "border-ink bg-ink text-white" : "border-[#E7E5E1] bg-white text-ink hover:bg-[#FAFAF9]"}`}
              >
                {m}
              </button>
            ))}
          </div>
        </fieldset>

        {method === "Bank transfer" ? (
          <Input
            label="Bank name"
            placeholder="e.g. BDO, BPI, UnionBank"
            maxLength={60}
            value={bankName}
            onChange={(e) => { setBankName(e.target.value); setError(""); }}
          />
        ) : null}
        <Input
          label="Account name"
          placeholder="Name of the account holder"
          maxLength={80}
          value={accountName}
          onChange={(e) => { setAccountName(e.target.value); setError(""); }}
        />
        <Input
          label={method === "Bank transfer" ? "Bank account number" : `${method} mobile number`}
          inputMode="numeric"
          placeholder={method === "Bank transfer" ? "Account number" : "09XX XXX XXXX"}
          value={accountNumber}
          onChange={(e) => { setAccountNumber(e.target.value); setError(""); }}
        />

        {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}

        <p className="text-[12px] font-medium leading-relaxed text-muted">
          This saves a withdrawal request. Online payouts aren’t connected yet, so no money is sent from this screen. Only the last four digits of your account number are saved.
        </p>
      </div>
    </BottomSheet>
  );
}

function LoadSheet({
  shopId,
  wallet,
  onUpdated,
  onClose,
  onHistory,
}: {
  shopId: string;
  wallet: EWalletView | null;
  onUpdated: (w: EWalletView) => void;
  onClose: () => void;
  onHistory: () => void;
}) {
  const amountId = useId();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<WalletMethod>("GCash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number | null>(null);

  if (saved !== null) {
    return <SavedRequest type="load" amountCentavos={saved} method={method} onClose={onClose} onHistory={onHistory} />;
  }

  async function submit() {
    const centavos = Math.round(Number(amount.replace(/,/g, "")) * 100);
    if (!Number.isFinite(centavos) || centavos < 10_000) {
      setError("Enter at least ₱100.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await api<{ data: { wallet: EWalletView } }>(`/businesses/${shopId}/e-wallet/load`, {
        method: "POST",
        body: { amountCentavos: centavos, method },
      });
      onUpdated(r.data.wallet);
      setSaved(centavos);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      title="Load E-wallet"
      subtitle="Add funds to your shop’s E-wallet"
      onClose={onClose}
      footer={
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy ? "Saving…" : "Request load"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor={amountId} className="mb-1.5 block text-[13px] font-bold text-ink">How much would you like to add?</label>
          <div className="flex h-12 items-center rounded-[14px] border border-[#E7E5E1] bg-white px-3.5 focus-within:border-ink">
            <span className="mr-1.5 text-[18px] font-bold text-muted">₱</span>
            <input
              id={amountId}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount}
              maxLength={10}
              onChange={(e) => { setAmount(e.target.value); setError(""); }}
              className="w-full bg-transparent text-[18px] font-bold tabular-nums text-ink outline-none"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Load amount presets">
            {LOAD_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setAmount(String(p)); setError(""); }}
                className="cursor-pointer rounded-full border border-[#E7E5E1] bg-white px-3 py-1 text-[12.5px] font-semibold text-ink hover:bg-[#FAFAF9]"
              >
                ₱{p.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-bold text-ink">Payment method</legend>
          <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-3 gap-2">
            {METHODS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={method === m}
                onClick={() => { setMethod(m); setError(""); }}
                className={`cursor-pointer rounded-[12px] border py-2.5 text-[13px] font-bold transition-colors ${method === m ? "border-ink bg-ink text-white" : "border-[#E7E5E1] bg-white text-ink hover:bg-[#FAFAF9]"}`}
              >
                {m}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex items-center justify-between rounded-[14px] border border-[#E7E5E1] bg-[#FAFAF9] px-3.5 py-2.5 text-[13px]">
          <span className="font-semibold text-muted">Current available balance</span>
          <b className="font-bold tabular-nums text-ink">{peso(wallet?.availableCentavos ?? 0) || "₱0"}</b>
        </div>

        {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}

        <p className="text-[12px] font-medium leading-relaxed text-muted">
          This saves a load request. Online top-ups aren’t connected yet, and your balance changes only after a load is completed.
        </p>
      </div>
    </BottomSheet>
  );
}

function StatusBadge({ status }: { status: WalletTransaction["status"] }) {
  const cls =
    status === "completed"
      ? "bg-[#F0FBF5] text-[#047857] border-[#CDEBD9]"
      : status === "cancelled"
        ? "bg-[#F4F4F2] text-[#787570] border-[#E7E5E1]"
        : "bg-amber-50 text-amber-800 border-amber-200";
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${cls}`}>
      {status}
    </span>
  );
}

function WalletHistorySheet({
  shopId,
  wallet,
  onUpdated,
  onClose,
}: {
  shopId: string;
  wallet: EWalletView | null;
  onUpdated: (w: EWalletView) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "load" | "withdraw">("all");
  const [status, setStatus] = useState<"all" | WalletTransaction["status"]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const all = wallet?.transactions ?? [];
  const filtered = all.filter(
    (t) => (filter === "all" || t.type === filter) && (status === "all" || t.status === status),
  );

  async function cancel(txId: string) {
    setBusyId(txId);
    setError("");
    try {
      const r = await api<{ data: EWalletView }>(`/businesses/${shopId}/e-wallet/transactions/${txId}/cancel`, { method: "POST" });
      onUpdated(r.data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <BottomSheet title="E-wallet history" subtitle="Loads and withdrawals for your shop" onClose={onClose} tall footer={<Button fullWidth variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 rounded-[16px] border border-[#E7E5E1] bg-[#FAFAF9] p-3.5">
          <div>
            <p className="text-[12px] font-semibold text-muted">Available balance</p>
            <b className="text-[20px] font-extrabold tabular-nums text-ink">{peso(wallet?.availableCentavos ?? 0) || "₱0"}</b>
          </div>
          <div>
            <p className="text-[12px] font-semibold text-muted">Pending requests</p>
            <b className="text-[20px] font-extrabold tabular-nums text-ink">{wallet?.pendingCount ?? 0}</b>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Transaction type" className="flex gap-1">
            {([["all", "All"], ["load", "Load"], ["withdraw", "Withdraw"]] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`cursor-pointer rounded-full px-3 py-1 text-[12.5px] font-bold ${filter === k ? "bg-ink text-white" : "border border-[#E7E5E1] bg-white text-[#57534E]"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label="Transaction status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="h-8 rounded-full border border-[#E7E5E1] bg-white px-3 text-[12.5px] font-semibold text-ink"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {error ? <p role="alert" className="text-[13px] font-semibold text-red-700">{error}</p> : null}

        {filtered.length === 0 ? (
          <div className="rounded-[16px] border border-[#E7E5E1] bg-white px-4 py-8 text-center">
            <p className="text-[13.5px] font-semibold text-muted">No E-wallet transactions yet.</p>
            {all.length > 0 ? (
              <button
                type="button"
                onClick={() => { setFilter("all"); setStatus("all"); }}
                className="mt-2 cursor-pointer text-[13px] font-bold text-ink hover:underline"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : (
          <ul aria-label="E-wallet transactions" className="divide-y divide-[#F0EFEA] rounded-[16px] border border-[#E7E5E1] bg-white">
            {filtered.map((t) => (
              <li key={t.id} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <b className="text-[14px] font-bold capitalize text-ink">{t.type}</b>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="mt-0.5 text-[12.5px] font-medium text-muted">
                    {t.method}{t.accountLast4 ? ` · ••••${t.accountLast4}` : ""} · {when(t.createdAt)}
                  </p>
                  {t.status === "pending" ? (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => void cancel(t.id)}
                      className="mt-1.5 cursor-pointer text-[12px] font-bold text-red-700 hover:underline disabled:opacity-50"
                    >
                      {busyId === t.id ? "Cancelling…" : "Cancel request"}
                    </button>
                  ) : null}
                </div>
                <b className={`flex-none text-[14.5px] font-extrabold tabular-nums ${t.type === "load" ? "text-[#047857]" : "text-ink"}`}>
                  {t.type === "load" ? "+" : "−"}{peso(t.amountCentavos)}
                </b>
              </li>
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}
