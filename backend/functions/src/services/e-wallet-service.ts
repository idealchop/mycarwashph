import { badRequest, notFound } from "../lib/errors.js";
import type { Business, EWalletState, WalletMethod, WalletTransaction } from "../models/types.js";
import type { Doc, DocStore } from "../store/doc-store.js";
import { writeAudit } from "./audit-service.js";
import { paths } from "./paths.js";

export interface EWalletView extends EWalletState {
  availableCentavos: number;
  pendingWithdrawCentavos: number;
  pendingCount: number;
}

const MAX_TRANSACTIONS = 100;

function viewOf(raw: EWalletState | null, nowIso: string): EWalletView {
  const balanceCentavos = Math.max(0, Number(raw?.balanceCentavos) || 0);
  const transactions = Array.isArray(raw?.transactions) ? raw.transactions : [];
  const pendingWithdrawCentavos = transactions
    .filter((t) => t.type === "withdraw" && t.status === "pending")
    .reduce((sum, t) => sum + t.amountCentavos, 0);
  const availableCentavos = Math.max(0, balanceCentavos - pendingWithdrawCentavos);
  const pendingCount = transactions.filter((t) => t.status === "pending").length;
  return {
    balanceCentavos,
    availableCentavos,
    pendingWithdrawCentavos,
    pendingCount,
    transactions,
    updatedAt: raw?.updatedAt ?? nowIso,
  };
}

function assertRiverPartnerOn(business: Doc<Business>) {
  if (business.riverMobile?.listed === false) {
    throw badRequest("Turn on River Partner to use your E-wallet.");
  }
}

export async function getEWallet(store: DocStore, businessId: string, now: Date): Promise<EWalletView> {
  const state = await store.get<EWalletState>(paths.eWallet(businessId));
  return viewOf(state, now.toISOString());
}

export async function requestEWalletLoad(
  store: DocStore,
  business: Doc<Business>,
  input: { amountCentavos: number; method: WalletMethod },
  actorUid: string,
  now: Date,
): Promise<{ wallet: EWalletView; transaction: WalletTransaction }> {
  assertRiverPartnerOn(business);
  const at = now.toISOString();
  const txItem: WalletTransaction = {
    id: `ew-${store.newId()}`,
    type: "load",
    amountCentavos: input.amountCentavos,
    method: input.method,
    status: "pending",
    createdAt: at,
    updatedAt: at,
  };

  let nextState!: EWalletState;
  await store.runTransaction(async (tx) => {
    const cur = await tx.get<EWalletState>(paths.eWallet(business.id));
    const balanceCentavos = Math.max(0, Number(cur?.balanceCentavos) || 0);
    const prev = Array.isArray(cur?.transactions) ? cur.transactions : [];
    nextState = {
      balanceCentavos,
      transactions: [txItem, ...prev].slice(0, MAX_TRANSACTIONS),
      updatedAt: at,
    };
    tx.set(paths.eWallet(business.id), { ...nextState });
    await writeAudit(
      store,
      business.id,
      {
        actor: { type: "user", id: actorUid },
        action: "ewallet.load_request",
        target: paths.eWallet(business.id),
        meta: { txId: txItem.id, amountCentavos: txItem.amountCentavos, method: txItem.method },
      },
      now,
      tx,
    );
  });

  return { wallet: viewOf(nextState, at), transaction: txItem };
}

export async function requestEWalletWithdraw(
  store: DocStore,
  business: Doc<Business>,
  input: { amountCentavos: number; method: WalletMethod; accountName: string; accountNumber: string; bankName?: string | null },
  actorUid: string,
  now: Date,
): Promise<{ wallet: EWalletView; transaction: WalletTransaction }> {
  assertRiverPartnerOn(business);
  if (input.method === "Bank transfer" && !input.bankName?.trim()) {
    throw badRequest("Enter the bank name.");
  }
  const digits = input.accountNumber.replace(/\D/g, "");
  if (digits.length < 4) throw badRequest("Enter a valid account or mobile number.");
  const last4 = digits.slice(-4);
  const at = now.toISOString();

  let txItem!: WalletTransaction;
  let nextState!: EWalletState;

  await store.runTransaction(async (tx) => {
    const cur = await tx.get<EWalletState>(paths.eWallet(business.id));
    const view = viewOf(cur, at);
    if (input.amountCentavos > view.availableCentavos) {
      throw badRequest("Withdrawal amount exceeds your available E-wallet balance.");
    }
    txItem = {
      id: `ew-${store.newId()}`,
      type: "withdraw",
      amountCentavos: input.amountCentavos,
      method: input.method,
      status: "pending",
      accountName: input.accountName.trim(),
      accountLast4: last4,
      bankName: input.method === "Bank transfer" ? (input.bankName?.trim() ?? null) : null,
      createdAt: at,
      updatedAt: at,
    };
    nextState = {
      balanceCentavos: view.balanceCentavos,
      transactions: [txItem, ...view.transactions].slice(0, MAX_TRANSACTIONS),
      updatedAt: at,
    };
    tx.set(paths.eWallet(business.id), { ...nextState });
    await writeAudit(
      store,
      business.id,
      {
        actor: { type: "user", id: actorUid },
        action: "ewallet.withdraw_request",
        target: paths.eWallet(business.id),
        meta: { txId: txItem.id, amountCentavos: txItem.amountCentavos, method: txItem.method },
      },
      now,
      tx,
    );
  });

  return { wallet: viewOf(nextState, at), transaction: txItem };
}

export async function cancelEWalletTransaction(
  store: DocStore,
  business: Doc<Business>,
  txId: string,
  actorUid: string,
  now: Date,
): Promise<EWalletView> {
  assertRiverPartnerOn(business);
  const at = now.toISOString();
  let nextState!: EWalletState;

  await store.runTransaction(async (tx) => {
    const cur = await tx.get<EWalletState>(paths.eWallet(business.id));
    const prev = Array.isArray(cur?.transactions) ? cur.transactions : [];
    const target = prev.find((t) => t.id === txId);
    if (!target) throw notFound("Transaction not found.");
    if (target.status !== "pending") throw badRequest("Only pending requests can be cancelled.");
    nextState = {
      balanceCentavos: Math.max(0, Number(cur?.balanceCentavos) || 0),
      transactions: prev.map((t) => (t.id === txId ? { ...t, status: "cancelled" as const, updatedAt: at } : t)),
      updatedAt: at,
    };
    tx.set(paths.eWallet(business.id), { ...nextState });
    await writeAudit(
      store,
      business.id,
      {
        actor: { type: "user", id: actorUid },
        action: "ewallet.request_cancel",
        target: paths.eWallet(business.id),
        meta: { txId },
      },
      now,
      tx,
    );
  });

  return viewOf(nextState, at);
}
