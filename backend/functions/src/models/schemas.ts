import { z } from "zod";
import { BILLING_PAYMENT_METHODS, PARTNER_BILLING_OPTIONS, PAYMENT_METHODS, PLANS, QUEUE_STATUSES, ROLES, SERVICE_CATEGORIES, SERVICE_ICONS, VEHICLE_SIZES, WALLET_METHODS } from "./types.js";

const name = z.string().trim().min(1).max(80);
/** Philippine mobile in E.164, e.g. +639171234567. */
export const phoneE164 = z.string().regex(/^\+639\d{9}$/, "Use a PH mobile number like +639171234567");
const centavos = z.number().int().min(0).max(100_000_000);
const vehicleSize = z.enum(VEHICLE_SIZES);
const id = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

const shopLocation = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  formattedAddress: z.string().trim().max(300).nullable().default(null),
  placeId: z.string().trim().max(256).nullable().default(null),
});


export const createBusinessSchema = z.object({
  name,
  phoneE164: phoneE164.optional(),
  address: z.string().trim().max(300).optional(),
  location: shopLocation.optional(),
});

export const updateBusinessSchema = z
  .object({
    name: name.optional(),
    phoneE164: phoneE164.nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    location: shopLocation.nullable().optional(),
    riverMobileListed: z.boolean().optional(),
    hours: z.string().trim().max(120).nullable().optional(),
    logoUrl: z.string().url().max(1000).nullable().optional(),
    bookingCapacity: z
      .object({ slotMins: z.number().int().min(15).max(240), maxBookingsPerSlot: z.number().int().min(1).max(50) })
      .optional(),
    dailyTargetCentavos: centavos.nullable().optional(),
    /** Replace the full shop photo URL list (HTTPS only, max 6). */
    photoUrls: z
      .array(z.string().url().refine((u) => u.startsWith("https://"), "Photo URLs must be https"))
      .max(6)
      .optional(),
  })
  .strict();

export const selectPartnerBillingSchema = z.object({
  partnerOption: z.enum(PARTNER_BILLING_OPTIONS),
});

export const confirmBillingPaymentSchema = z.object({
  method: z.enum(BILLING_PAYMENT_METHODS),
  paymentRef: z.string().trim().max(120).nullable().optional(),
  /** Optional override; defaults to the Partner price for the selected option. */
  amountCentavos: centavos.optional(),
});

export const activateBillingSchema = z.object({
  status: z.enum(["active", "suspended", "unpaid"]).default("active"),
  /** ISO date; for monthly Partner. Null = lifetime / no expiry. */
  expiresAt: z.string().datetime().nullable().optional(),
});

export const setPlanSchema = z.object({ plan: z.enum(PLANS) });

export const serviceSchema = z.object({
  name,
  durationMins: z.number().int().min(5).max(600).optional(),
  category: z.enum(SERVICE_CATEGORIES).default("car-wash"),
  icon: z.enum(SERVICE_ICONS).nullable().optional(),
  pricesBySize: z.partialRecord(vehicleSize, centavos.nullable()).default({}),
  active: z.boolean().default(true),
  listedOnRiverMobile: z.boolean().default(true),
});
export const updateServiceSchema = serviceSchema.extend({ category: z.enum(SERVICE_CATEGORIES) }).partial().strict();

const staffIdSchema = z.string().trim().min(1).max(120).regex(/^(link|member):[A-Za-z0-9_-]{1,100}$/);

export const baySchema = z.object({
  name: z.string().trim().min(1).max(40),
  active: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  staffId: staffIdSchema.nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  hasCustomer: z.boolean().optional(),
});
export const updateBaySchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
    staffId: staffIdSchema.nullable().optional(),
    notes: z.string().trim().max(300).nullable().optional(),
    hasCustomer: z.boolean().optional(),
  })
  .strict();

export const toggleBaySchema = z.object({
  hasCustomer: z.boolean(),
});

export const staffPhotoSchema = z.object({
  staffId: staffIdSchema,
  photoUrl: z
    .string()
    .url()
    .max(1000)
    .refine((u) => u.startsWith("https://"), "Photo URL must be https")
    .nullable(),
});

export const riverPartnerToggleSchema = z.object({
  enabled: z.boolean(),
});

export const walletLoadSchema = z.object({
  amountCentavos: z.number().int().min(10_000).max(50_000_000),
  method: z.enum(WALLET_METHODS),
});

export const walletWithdrawSchema = z.object({
  amountCentavos: z.number().int().min(10_000).max(50_000_000),
  method: z.enum(WALLET_METHODS),
  accountName: z.string().trim().min(2).max(80),
  accountNumber: z.string().trim().min(4).max(32),
  bankName: z.string().trim().max(60).nullable().optional(),
});

export const customerSchema = z.object({
  name,
  phoneE164: phoneE164.nullable().default(null),
  vehicleSize: vehicleSize.nullable().default(null),
});

export const verifyScanSchema = z.object({
  /** Raw QR payload from River Mobile: MCW1.<businessId>.<bookingId>.<code> */
  payload: z.string().trim().min(10).max(200),
});

/** Walk-in: services picked from Settings > Services; the price is computed server-side. No plate number. */
export const queueCreateSchema = z.object({
  serviceIds: z.array(id).max(10).default([]),
  vehicleSize: vehicleSize.default("medium"),
  customerName: z.string().trim().max(80).nullable().default(null),
  notes: z.string().trim().max(500).nullable().default(null),
  customerId: id.nullable().default(null),
});

export const queueUpdateSchema = z
  .object({
    status: z.enum(QUEUE_STATUSES).optional(),
    bayId: id.nullable().optional(),
    /** Edit the order before it is paid: services and size (price recomputed), name, notes. */
    serviceIds: z.array(id).min(1).max(10).optional(),
    vehicleSize: vehicleSize.optional(),
    customerName: z.string().trim().max(80).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    /** Required when moving to `paid`: how the customer paid. Amount defaults to the order total. */
    sale: z
      .object({
        amountCentavos: centavos.optional(),
        method: z.enum(PAYMENT_METHODS),
        paymentRef: z.string().trim().max(80).nullable().optional(),
        paymentQrPayload: z.string().trim().max(500).nullable().optional(),
        customerName: z.string().trim().max(80).nullable().optional(),
      })
      .optional(),
  })
  .strict();

export const inviteMemberSchema = z
  .object({
    phoneE164: phoneE164.optional(),
    email: z.string().trim().email().max(120).optional(),
    role: z.enum(ROLES).default("staff"),
  })
  .strict()
  .refine((v) => Boolean(v.phoneE164 || v.email), { message: "Provide a phone number or email." })
  .refine((v) => v.role !== "owner", { message: "Cannot invite as owner." });

export const recordSaleSchema = z.object({
  queueItemId: id.nullable().optional(),
  bookingId: id.nullable().optional(),
  amountCentavos: centavos,
  method: z.enum(PAYMENT_METHODS),
  paymentRef: z.string().trim().max(80).nullable().optional(),
  paymentQrPayload: z.string().trim().max(500).nullable().optional(),
  serviceIds: z.array(id).max(10).default([]),
  vehicleSize: vehicleSize.nullable().optional(),
  customerName: z.string().trim().max(80).nullable().optional(),
});

export const createExpenseSchema = z.object({
  amountCentavos: centavos.refine((v) => v > 0, "Amount must be more than zero"),
  note: z.string().trim().min(1).max(80),
  /** Manila day YYYYMMDD; defaults to today. */
  date: z.string().regex(/^\d{8}$/).optional(),
});

// River Mobile allows signed-in customers without a phone, including migrated accounts.
const riverCustomerPhone = z.preprocess(
  (value) => value === null || (typeof value === "string" && value.trim() === "") ? undefined : value,
  phoneE164.optional(),
);

export const v1CreateBookingSchema = z.object({
  shopId: id,
  serviceIds: z.array(id).min(1).max(10),
  vehicleSize,
  /** Accepted for compatibility with River Mobile; not stored. */
  plate: z.string().trim().max(12).optional(),
  slotStart: z.iso.datetime({ offset: true }),
  customer: z.object({
    ref: z.string().min(1).max(128),
    name,
    phoneE164: riverCustomerPhone,
  }),
  externalBookingRef: z.string().max(128).optional(),
  notes: z.string().max(500).optional(),
});

/** POST /v1/orders: the shared River contract (openapi.yaml OrderCreate), booking kind only. */
export const v1CreateOrderSchema = z.object({
  shopId: id,
  kind: z.literal("booking"),
  source: z.literal("river_mobile"),
  lines: z.array(z.object({ id, quantity: z.number().int().min(1).max(10).optional() })).min(1).max(10),
  slot: z.object({ start: z.iso.datetime({ offset: true }) }),
  vehicleSize,
  /** Accepted for compatibility; never stored (no plate numbers). */
  plate: z.string().trim().max(12).optional(),
  customer: z.object({ ref: z.string().min(1).max(128), name, phoneE164: riverCustomerPhone }),
  externalRef: z.string().max(128).optional(),
  notes: z.string().max(500).optional(),
});

export const v1CancelSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});

export const v1CheckInSchema = z.object({
  /** Payload of the printed shop QR scanned in River Mobile: MCW-SHOP.<shopId> (unsigned placeholder). */
  shopQr: z.string().trim().min(5).max(200),
});

