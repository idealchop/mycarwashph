"use client";

import { firebaseAuth } from "./firebase";
import { staffLinkToken } from "./staff-link";

/**
 * Same-origin proxy (app/api/[...path]/route.ts) to the private shop API function
 * of this environment. NEXT_PUBLIC_API_BASE_URL can point elsewhere if needed.
 */
const apiBase = () => process.env.NEXT_PUBLIC_API_BASE_URL || "/api";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Calls the shop API (via /api) with the signed-in user's Firebase ID token. */
export async function api<T>(path: string, init: { method?: string; body?: unknown; guest?: boolean } = {}): Promise<T> {
  const auth = firebaseAuth();
  // Screens may load from cache before Firebase restores the session; wait for it instead of failing with 401.
  const staffLink = staffLinkToken();
  if (!auth.currentUser && !init.guest && !staffLink) await auth.authStateReady();
  const user = auth.currentUser;
  // No account on a staff-link device: the link token authorises queue-only requests (server-checked).
  const linkOnly = !user && !!staffLink;
  if (!user && !init.guest && !linkOnly) throw new ApiError(401, "unauthorized", "Please sign in.");
  const token = user ? await user.getIdToken() : null;
  const res = await fetch(`${apiBase()}${path}`, {
    method: init.method ?? "GET",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(linkOnly ? { "X-Staff-Link": staffLink! } : {}), ...(init.body ? { "Content-Type": "application/json" } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.code ?? "error", json.title ?? "Something went wrong.");
  return json as T;
}

export type Plan = "partner" | "paid";
export type PartnerBillingOption = "monthly" | "lifetime" | "lifetime_5plus";
export type BillingStatus = "trial" | "unpaid" | "pending" | "active" | "suspended";
export type BillingPaymentMethod = "gcash" | "maya" | "bank" | "other";

export interface ShopLocation {
  lat: number;
  lng: number;
  formattedAddress: string | null;
  placeId: string | null;
}

export interface BusinessBilling {
  partnerOption: PartnerBillingOption | null;
  status: BillingStatus;
  lastPayment: {
    amountCentavos: number;
    method: BillingPaymentMethod;
    paymentRef: string | null;
    recordedAt: string;
    recordedBy: string;
  } | null;
  activatedAt: string | null;
  expiresAt: string | null;
  checkoutProvider: "manual" | "stub" | null;
}

export interface BusinessProfile {
  id: string;
  name: string;
  plan: Plan;
  planStatus?: "active" | "suspended";
  phoneE164?: string | null;
  address?: string | null;
  location?: ShopLocation | null;
  riverMobile?: { listed: boolean; listedAt: string | null };
  bookingCapacity?: { slotMins: number; maxBookingsPerSlot: number };
  settings?: { dailyTargetCentavos: number | null };
  photoUrls?: string[];
  hours?: string | null;
  logoUrl?: string | null;
  billing?: BusinessBilling | null;
}

export interface MeResponse {
  user: { uid: string; phoneNumber: string | null; email: string | null; name: string | null };
  businesses: {
    id: string;
    name: string;
    plan: Plan;
    planStatus?: "active" | "suspended";
    role: "owner" | "staff";
    address?: string | null;
    location?: ShopLocation | null;
    phoneE164?: string | null;
    riverMobileListed?: boolean;
    settings?: { dailyTargetCentavos: number | null };
    photoUrls?: string[];
    logoUrl?: string | null;
    hours?: string | null;
    billing?: BusinessBilling | null;
  }[];
}
export interface Booking {
  id: string;
  reference: string;
  status: string;
  serviceIds: string[];
  vehicleSize: string;
  scheduledStart: string;
  customerSnapshot: { name: string; phoneE164: string | null };
  source: string;
  checkedInAt: string | null;
  queueItemId?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
export type ServiceCategory = "car-wash" | "interior" | "detailing" | "wax-coating" | "engine" | "add-ons";
/** Carwash 3D set; older docs may still hold generic pack names (rendered through the legacy map). */
export type ServiceIconName =
  | "carwash" | "foam" | "pressure-washer" | "vacuum" | "wax" | "tire-shine" | "engine" | "interior" | "detailing" | "sedan" | "suv" | "motorcycle"
  | "bubbles" | "sparkle" | "tyre" | "drop" | "car" | "shield" | "coin" | "check";
export interface Service {
  id: string;
  name: string;
  /** Legacy; no longer shown. */
  durationMins?: number;
  category?: ServiceCategory;
  icon?: ServiceIconName | null;
  pricesBySize: Partial<Record<string, number | null>>;
  active?: boolean;
  listedOnRiverMobile?: boolean;
}
export interface Bay {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
  staffId?: string | null;
  notes?: string | null;
  hasCustomer?: boolean;
  occupiedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
export interface BayStaffMember {
  id: string;
  kind: "link" | "member";
  name: string;
  role: "owner" | "staff";
  photoUrl: string | null;
}
export interface RiverPartnerLocation {
  id: string;
  name: string;
  address: string | null;
  hasPin: boolean;
  listed: boolean;
}
export interface RiverPartnerState {
  enabled: boolean;
  locations: RiverPartnerLocation[];
}
export type WalletMethod = "GCash" | "Maya" | "Bank transfer";
export interface WalletTransaction {
  id: string;
  type: "load" | "withdraw";
  amountCentavos: number;
  method: WalletMethod;
  status: "pending" | "completed" | "cancelled";
  accountName?: string | null;
  accountLast4?: string | null;
  bankName?: string | null;
  createdAt: string;
  updatedAt?: string;
}
export interface EWalletView {
  balanceCentavos: number;
  availableCentavos: number;
  pendingWithdrawCentavos: number;
  pendingCount: number;
  transactions: WalletTransaction[];
  updatedAt: string;
}
export interface QueueItem {
  id: string;
  queueNumber: number;
  status: string;
  bayId: string | null;
  serviceIds: string[];
  vehicleSize?: string | null;
  source: string;
  startedAt: string | null;
  doneAt?: string | null;
  bookingId?: string | null;
  /** Service lines + total, priced server-side from Settings > Services. */
  lines?: OrderLine[];
  totalCentavos?: number;
  durationMins?: number;
  customerName?: string | null;
  notes?: string | null;
  paidAt?: string | null;
  paymentMethod?: PaymentMethod | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderLine {
  serviceId: string;
  name: string;
  priceCentavos: number;
  durationMins?: number;
}

export type PaymentMethod = "cash" | "gcash" | "maya" | "other";

export interface Sale {
  vehicleSize?: string | null;
  id: string;
  amountCentavos: number;
  method: PaymentMethod;
  paymentRef: string | null;
  status: string;
  serviceIds: string[];
  queueItemId?: string | null;
  bookingId?: string | null;
  customerName: string | null;
  customerSource?: string | null;
  isRiverCustomer?: boolean;
  paidAt: string;
}

export interface SalesSummary {
  date: string;
  totalCentavos: number;
  cars: number;
  byHour: { hour: number; label: string; centavos: number; count: number }[];
  recent: Sale[];
  previousDayTotalCentavos: number;
  /** Mon–Sun week holding `date` (older API builds may omit it). */
  week?: { from: string; to: string; totalCentavos: number; cars: number; days: { date: string; dow: string; centavos: number; cars: number }[] };
}

export interface Member {
  id: string;
  uid: string;
  role: "owner" | "staff";
  status: string;
  displayName: string | null;
  phoneE164: string | null;
  email: string | null;
}

export interface Invite {
  id: string;
  phoneE164: string | null;
  email: string | null;
  role: "owner" | "staff";
  status: string;
  createdAt: string;
}

export interface AlertItem {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  bookingId: string | null;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phoneE164: string | null;
  vehicleSize: string | null;
}

export interface VerifyResult {
  booking: Booking;
  queueItem: QueueItem | null;
}

export type Expense = { id: string; amountCentavos: number; note: string; date: string; createdBy: string; createdAt: string };
export type FinanceWeek = {
  from: string;
  to: string;
  days: { date: string; dow: string; salesCentavos: number; cars: number; expensesCentavos: number; profitCentavos: number }[];
  totals: { salesCentavos: number; cars: number; expensesCentavos: number; profitCentavos: number };
  expenses: Expense[];
};

export interface StaffLinkSession {
  name: string;
  uid: string;
  linkId: string;
  staffId: string;
  photoUrl: string | null;
  bay: { id: string; name: string; hasCustomer: boolean; occupiedAt: string | null } | null;
  business: MeResponse["businesses"][number];
}

export interface StaffOwnSales {
  staffId: string;
  range: "today" | "7d" | "30d";
  date: string;
  totalCentavos: number;
  cars: number;
  week: {
    from: string;
    to: string;
    totalCentavos: number;
    cars: number;
    days: { date: string; dow: string; centavos: number; cars: number }[];
  };
  rows: Sale[];
}
