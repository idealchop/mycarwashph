import { notFound, unprocessable } from "../lib/errors.js";
import { manilaDayKey } from "../lib/time.js";
import type { Booking, PaymentMethod, QueueItem, Sale, VehicleSize } from "../models/types.js";
import { isRiverSource } from "./queue-service.js";
import type { Doc, DocStore } from "../store/doc-store.js";
import { writeAudit } from "./audit-service.js";
import { paths } from "./paths.js";

export type EnrichedSale = Doc<Sale> & {
  customerSource?: string | null;
  isRiverCustomer?: boolean;
};

async function enrichSalesWithOrigin(store: DocStore, businessId: string, rows: Doc<Sale>[]): Promise<EnrichedSale[]> {
  if (!rows.length) return [];
  const bookingCache = new Map<string, Doc<Booking> | null>();
  const queueCache = new Map<string, Doc<QueueItem> | null>();

  async function resolveBooking(s: Doc<Sale>): Promise<Doc<Booking> | null> {
    let bId = s.bookingId ?? null;
    if (!bId && s.queueItemId) {
      if (!queueCache.has(s.queueItemId)) {
        queueCache.set(s.queueItemId, await store.get<QueueItem>(paths.queueItem(businessId, s.queueItemId)));
      }
      bId = queueCache.get(s.queueItemId)?.bookingId ?? null;
    }
    if (!bId) return null;
    if (!bookingCache.has(bId)) {
      bookingCache.set(bId, await store.get<Booking>(paths.booking(businessId, bId)));
    }
    return bookingCache.get(bId) ?? null;
  }

  const out: EnrichedSale[] = [];
  for (const s of rows) {
    const b = await resolveBooking(s);
    const customerSource = b?.source ?? null;
    out.push({
      ...s,
      customerSource,
      isRiverCustomer: isRiverSource(customerSource),
    });
  }
  return out;
}

export interface RecordSaleInput {
  queueItemId?: string | null;
  bookingId?: string | null;
  bayId?: string | null;
  staffId?: string | null;
  staffName?: string | null;
  amountCentavos: number;
  method: PaymentMethod;
  paymentRef?: string | null;
  paymentQrPayload?: string | null;
  serviceIds?: string[];
  vehicleSize?: VehicleSize | null;
  customerName?: string | null;
}

export async function recordSale(
  store: DocStore,
  businessId: string,
  input: RecordSaleInput,
  recordedBy: string,
  now: Date,
): Promise<Doc<Sale>> {
  // Tenant wall: linked queue items and bookings must belong to this shop.
  if (input.queueItemId && !(await store.get(paths.queueItem(businessId, input.queueItemId)))) {
    throw unprocessable("That queue item is not in this shop.", "invalid_queue_item");
  }
  if (input.bookingId && !(await store.get(paths.booking(businessId, input.bookingId)))) {
    throw unprocessable("That booking is not in this shop.", "invalid_booking");
  }
  const id = store.newId();
  const at = now.toISOString();
  const sale: Sale = {
    queueItemId: input.queueItemId ?? null,
    bookingId: input.bookingId ?? null,
    bayId: input.bayId ?? null,
    staffId: input.staffId ?? null,
    staffName: input.staffName ?? null,
    amountCentavos: input.amountCentavos,
    method: input.method,
    paymentRef: input.paymentRef ?? null,
    paymentQrPayload: input.paymentQrPayload ?? null,
    status: "recorded",
    serviceIds: input.serviceIds ?? [],
    vehicleSize: input.vehicleSize ?? null,
    customerName: input.customerName ?? null,
    recordedBy,
    paidAt: at,
    createdAt: at,
    updatedAt: at,
  };
  await store.create(paths.sale(businessId, id), { ...sale });
  await writeAudit(
    store,
    businessId,
    { actor: { type: "user", id: recordedBy }, action: "sale.record", target: paths.sale(businessId, id), meta: { amountCentavos: sale.amountCentavos, method: sale.method } },
    now,
  );
  return { ...sale, id };
}

export async function listSales(
  store: DocStore,
  businessId: string,
  opts?: { limit?: number; from?: string; to?: string; bayId?: string; staffId?: string },
) {
  const where: [string, "==" | "<" | ">=", unknown][] = [];
  if (opts?.from) where.push(["paidAt", ">=", opts.from]);
  if (opts?.to) where.push(["paidAt", "<", opts.to]);
  const rows = await store.list<Sale>(paths.sales(businessId), {
    ...(where.length ? { where } : {}),
    orderBy: { field: "paidAt", direction: "desc" },
    limit: opts?.limit ?? 200,
  });
  if (!opts?.bayId && !opts?.staffId) return enrichSalesWithOrigin(store, businessId, rows);

  const out: Doc<Sale>[] = [];
  for (const s of rows) {
    if (s.status === "void") continue;
    if (opts.staffId && s.staffId === opts.staffId) {
      out.push(s);
      continue;
    }
    if (opts.bayId) {
      if (s.bayId === opts.bayId) {
        out.push(s);
        continue;
      }
      if (!s.bayId && s.queueItemId) {
        const q = await store.get<{ bayId?: string | null }>(paths.queueItem(businessId, s.queueItemId));
        if (q?.bayId === opts.bayId) {
          out.push(s);
        }
      }
    }
  }
  return enrichSalesWithOrigin(store, businessId, out);
}

export interface SalesSummary {
  date: string;
  totalCentavos: number;
  cars: number;
  byHour: { hour: number; label: string; centavos: number; count: number }[];
  recent: EnrichedSale[];
  previousDayTotalCentavos: number;
  /** Mon–Sun week holding `date` (Home "Your weekly sales" card, Barbers.ph weekly profit layout). */
  week: { from: string; to: string; totalCentavos: number; cars: number; days: { date: string; dow: string; centavos: number; cars: number }[] };
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Aggregates sales for a Manila calendar day (and previous day for change %). */
export async function salesSummary(store: DocStore, businessId: string, dayKey: string, recentLimit = 8): Promise<SalesSummary> {
  const all = await store.list<Sale>(paths.sales(businessId), {
    orderBy: { field: "paidAt", direction: "desc" },
    limit: 500,
  });
  const active = all.filter((s) => s.status === "recorded");
  const inDay = (s: Sale, key: string) => manilaDayKey(new Date(s.paidAt)) === key;
  const today = active.filter((s) => inDay(s, dayKey));
  // previous Manila day
  const noon = new Date(`${dayKey.slice(0, 4)}-${dayKey.slice(4, 6)}-${dayKey.slice(6, 8)}T12:00:00+08:00`);
  const prevKey = manilaDayKey(new Date(noon.getTime() - 86_400_000));
  const yesterday = active.filter((s) => inDay(s, prevKey));

  const byHourMap = new Map<number, { centavos: number; count: number }>();
  for (const s of today) {
    const hour = Number(
      new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", hourCycle: "h23" }).format(new Date(s.paidAt)),
    );
    const row = byHourMap.get(hour) ?? { centavos: 0, count: 0 };
    row.centavos += s.amountCentavos;
    row.count += 1;
    byHourMap.set(hour, row);
  }
  const hours = [...byHourMap.keys()].sort((a, b) => a - b);
  const span = hours.length ? hours : [7, 8, 9, 10, 11, 12, 13];
  const from = Math.min(...span, 7);
  const to = Math.max(...span, 13);
  const byHour = [];
  for (let h = from; h <= to; h++) {
    const row = byHourMap.get(h) ?? { centavos: 0, count: 0 };
    const label =
      h === 0 ? "12a" : h < 12 ? `${h}a` : h === 12 ? "12p" : `${h - 12}p`;
    byHour.push({ hour: h, label, centavos: row.centavos, count: row.count });
  }

  // Monday-start week around dayKey (Manila calendar days; noon avoids DST/offset edge cases).
  const dow = new Date(noon.getTime()).getUTCDay();
  const monday = noon.getTime() - ((dow + 6) % 7) * 86_400_000;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday + i * 86_400_000);
    const key = manilaDayKey(d);
    const inIt = active.filter((x) => inDay(x, key));
    return { date: key, dow: DOW[d.getUTCDay()]!, centavos: inIt.reduce((t, x) => t + x.amountCentavos, 0), cars: inIt.length };
  });
  const week = { from: days[0]!.date, to: days[6]!.date, totalCentavos: days.reduce((t, d) => t + d.centavos, 0), cars: days.reduce((t, d) => t + d.cars, 0), days };

  return {
    week,
    date: dayKey,
    totalCentavos: today.reduce((t, s) => t + s.amountCentavos, 0),
    cars: today.length,
    byHour,
    recent: await enrichSalesWithOrigin(store, businessId, today.slice(0, recentLimit)),
    previousDayTotalCentavos: yesterday.reduce((t, s) => t + s.amountCentavos, 0),
  };
}

export async function getSale(store: DocStore, businessId: string, saleId: string) {
  const sale = await store.get<Sale>(paths.sale(businessId, saleId));
  if (!sale) throw notFound("Sale not found.");
  return sale;
}

export interface StaffOwnSalesResult {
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
  rows: EnrichedSale[];
}

/**
 * Staff-scoped sales view: returns ONLY recorded sales attributed to the given staffId
 * (never full shop totals or other staff members' sales).
 */
export async function staffOwnSales(
  store: DocStore,
  businessId: string,
  staffId: string,
  opts: { date?: string; range?: "today" | "7d" | "30d" },
  now: Date,
): Promise<StaffOwnSalesResult> {
  const date = opts.date && /^\d{8}$/.test(opts.date) ? opts.date : manilaDayKey(now);
  const range = opts.range ?? "today";
  const all = await store.list<Sale>(paths.sales(businessId), {
    orderBy: { field: "paidAt", direction: "desc" },
    limit: 500,
  });
  const mine = all.filter((s) => s.status === "recorded" && s.staffId === staffId);

  const noon = new Date(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T12:00:00+08:00`);
  const dow = noon.getUTCDay();
  const mondayMs = noon.getTime() - ((dow + 6) % 7) * 86_400_000;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mondayMs + i * 86_400_000);
    const key = manilaDayKey(d);
    const hit = mine.filter((s) => manilaDayKey(new Date(s.paidAt)) === key);
    return {
      date: key,
      dow: DOW[d.getUTCDay()]!,
      centavos: hit.reduce((sum, s) => sum + s.amountCentavos, 0),
      cars: hit.length,
    };
  });
  const week = {
    from: days[0]!.date,
    to: days[6]!.date,
    totalCentavos: days.reduce((sum, d) => sum + d.centavos, 0),
    cars: days.reduce((sum, d) => sum + d.cars, 0),
    days,
  };

  let rows: Doc<Sale>[];
  if (range === "today") {
    rows = mine.filter((s) => manilaDayKey(new Date(s.paidAt)) === date);
  } else {
    const windowDays = range === "7d" ? 7 : 30;
    const endKey = date;
    const startKey = manilaDayKey(new Date(noon.getTime() - (windowDays - 1) * 86_400_000));
    rows = mine.filter((s) => {
      const k = manilaDayKey(new Date(s.paidAt));
      return k >= startKey && k <= endKey;
    });
  }

  return {
    staffId,
    range,
    date,
    totalCentavos: rows.reduce((sum, s) => sum + s.amountCentavos, 0),
    cars: rows.length,
    week,
    rows: await enrichSalesWithOrigin(store, businessId, rows),
  };
}
