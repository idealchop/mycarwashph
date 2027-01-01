import type { AuthUser } from "../auth/token-verifier.js";
import { notFound } from "../lib/errors.js";
import type { Business, Member, Plan } from "../models/types.js";
import type { Doc, DocStore } from "../store/doc-store.js";
import { writeAudit } from "./audit-service.js";
import { defaultBilling } from "./billing-service.js";
import { paths } from "./paths.js";
import { seedStarterServices } from "./starter-services.js";
import { riverGeoFor } from "../river/geo.js";

export interface CreateBusinessInput {
  name: string;
  phoneE164?: string;
  address?: string;
  location?: Business["location"];
}

/**
 * Creates a business and its owner membership atomically. Every new shop starts
 * on the Partner plan; only a platform admin can move it to Pro / Lifetime.
 */
export async function createBusiness(
  store: DocStore,
  user: AuthUser,
  input: CreateBusinessInput,
  now: Date,
): Promise<{ business: Doc<Business>; member: Doc<Member> }> {
  const existingOwned = (await listMyBusinesses(store, user.uid)).filter((r) => r.role === "owner");
  // River Partner is ON by default for a new owner. An added location follows the owner's current
  // choice: ON unless every location they already own was explicitly turned off.
  const inheritRiverPartner = existingOwned.length === 0
    ? true
    : existingOwned.some((r) => r.business.riverMobile?.listed !== false);
  const businessId = store.newId();
  const at = now.toISOString();
  const loc = input.location ?? null;
  const riverMobile = { listed: inheritRiverPartner, listedAt: inheritRiverPartner ? at : null };
  const business: Business = {
    name: input.name,
    ownerUid: user.uid,
    plan: "partner",
    planStatus: "active",
    phoneE164: input.phoneE164 ?? user.phoneNumber ?? null,
    address: input.address ?? loc?.formattedAddress ?? null,
    location: loc,
    riverMobile,
    riverGeo: riverGeoFor({ riverMobile, location: loc, deletedAt: null }),
    starterServicesAt: now.toISOString(),
    bookingCapacity: { slotMins: 60, maxBookingsPerSlot: 2 },
    settings: { dailyTargetCentavos: null },
    photoUrls: [],
    billing: defaultBilling(),
    createdAt: at,
    updatedAt: at,
  };
  const member: Member = {
    uid: user.uid,
    businessId,
    role: "owner",
    status: "active",
    displayName: user.name ?? null,
    phoneE164: user.phoneNumber ?? null,
    email: user.email ?? null,
    invitedBy: null,
    createdAt: at,
    updatedAt: at,
  };
  await store.runTransaction(async (tx) => {
    tx.create(paths.business(businessId), { ...business });
    tx.create(paths.member(businessId, user.uid), { ...member });
    seedStarterServices(store, tx, businessId, at);
    await writeAudit(store, businessId, { actor: { type: "user", id: user.uid }, action: "business.create", target: paths.business(businessId), meta: null }, now, tx);
  });
  return { business: { ...business, id: businessId }, member: { ...member, id: user.uid } };
}

/** Businesses the user is an active member of (collection-group query on members.uid). */
export async function listMyBusinesses(store: DocStore, uid: string) {
  const memberships = await store.listGroup<Member>("members", { where: [["uid", "==", uid]] });
  const active = memberships.filter((m) => m.status === "active");
  const rows = await Promise.all(
    active.map(async (m) => {
      const business = await store.get<Business>(paths.business(m.businessId));
      return business && !business.deletedAt ? { business, role: m.role } : null;
    }),
  );
  return rows.filter((r): r is NonNullable<typeof r> => r !== null);
}

export interface UpdateBusinessInput {
  name?: string;
  phoneE164?: string | null;
  address?: string | null;
  location?: Business["location"];
  riverMobileListed?: boolean;
  bookingCapacity?: Business["bookingCapacity"];
  dailyTargetCentavos?: number | null;
  photoUrls?: string[];
  hours?: string | null;
  logoUrl?: string | null;
}

export async function updateBusiness(
  store: DocStore,
  business: Doc<Business>,
  actorUid: string,
  input: UpdateBusinessInput,
  now: Date,
): Promise<Doc<Business>> {
  const at = now.toISOString();
  const patch: Partial<Business> = { updatedAt: at };
  if (input.name !== undefined) patch.name = input.name;
  if (input.phoneE164 !== undefined) patch.phoneE164 = input.phoneE164;
  if (input.address !== undefined) patch.address = input.address;
  if (input.location !== undefined) {
    patch.location = input.location;
    if (input.location?.formattedAddress && input.address === undefined) {
      patch.address = input.location.formattedAddress;
    }
  }
  if (input.hours !== undefined) patch.hours = input.hours;
  if (input.logoUrl !== undefined) patch.logoUrl = input.logoUrl && input.logoUrl.startsWith("https://") ? input.logoUrl : null;
  if (input.bookingCapacity !== undefined) patch.bookingCapacity = input.bookingCapacity;
  if (input.riverMobileListed !== undefined && input.riverMobileListed !== business.riverMobile.listed) {
    patch.riverMobile = { listed: input.riverMobileListed, listedAt: input.riverMobileListed ? at : null };
  }
  if (input.dailyTargetCentavos !== undefined) {
    patch.settings = { ...(business.settings ?? { dailyTargetCentavos: null }), dailyTargetCentavos: input.dailyTargetCentavos };
  }
  if (input.photoUrls !== undefined) {
    const cleaned = [...new Set(input.photoUrls.filter((u) => typeof u === "string" && u.startsWith("https://")))].slice(0, 6);
    patch.photoUrls = cleaned;
  }
  // Keep the River Mobile near-me index field in step with listing + map pin.
  patch.riverGeo = riverGeoFor({ ...business, ...patch });
  await store.update(paths.business(business.id), patch);
  await writeAudit(store, business.id, { actor: { type: "user", id: actorUid }, action: "business.update", target: paths.business(business.id), meta: { fields: Object.keys(input) } }, now);
  return { ...business, ...patch };
}

/** Platform-admin only (River Apps): switch Partner <-> Paid. Billing lives in billing-service. */
export async function setPlan(store: DocStore, businessId: string, plan: Plan, adminUid: string, now: Date) {
  const business = await store.get<Business>(paths.business(businessId));
  if (!business) throw notFound("Shop not found.");
  await store.update(paths.business(businessId), { plan, updatedAt: now.toISOString() });
  await writeAudit(store, businessId, { actor: { type: "user", id: adminUid }, action: "business.plan.set", target: paths.business(businessId), meta: { from: business.plan, to: plan } }, now);
  return { ...business, plan };
}

/**
 * Remove a shop (owner, Barbers.ph "Remove location"). Soft delete: the documents stay for records and audit,
 * every membership is deactivated so nobody can open it, and the River Mobile listing is turned off.
 */
export async function removeBusiness(store: DocStore, businessId: string, actorUid: string, now: Date) {
  const at = now.toISOString();
  const members = await store.list<Member>(paths.members(businessId));
  await store.runTransaction(async (tx) => {
    const b = await tx.get<Business>(paths.business(businessId));
    if (!b || b.deletedAt) return;
    tx.update(paths.business(businessId), { deletedAt: at, updatedAt: at, riverMobile: { ...(b.riverMobile ?? {}), listed: false }, riverGeo: null });
    for (const m of members) tx.update(paths.member(businessId, m.id), { status: "removed", updatedAt: at });
    await writeAudit(store, businessId, { actor: { type: "user", id: actorUid }, action: "business.remove", target: paths.business(businessId), meta: null }, now, tx);
  });
}

/** River Partner state across all shops the user owns (never shops where they are only staff). */
export async function getRiverPartnerState(store: DocStore, uid: string) {
  const mine = (await listMyBusinesses(store, uid)).filter((r) => r.role === "owner");
  const locations = mine.map(({ business }) => ({
    id: business.id,
    name: business.name,
    address: business.address ?? business.location?.formattedAddress ?? null,
    hasPin: Boolean(business.location),
    listed: business.riverMobile?.listed !== false,
  }));
  return {
    enabled: locations.some((l) => l.listed),
    locations,
  };
}

/** Toggles River Partner on/off across every shop this user owns (staff-only shops untouched). */
export async function setRiverPartnerForOwner(store: DocStore, uid: string, enabled: boolean, now: Date) {
  const mine = (await listMyBusinesses(store, uid)).filter((r) => r.role === "owner");
  const at = now.toISOString();
  for (const { business } of mine) {
    const nextRiver = { listed: enabled, listedAt: enabled ? (business.riverMobile?.listedAt ?? at) : null };
    const nextGeo = riverGeoFor({ ...business, riverMobile: nextRiver });
    await store.update(paths.business(business.id), {
      riverMobile: nextRiver,
      riverGeo: nextGeo,
      updatedAt: at,
    });
    await writeAudit(
      store,
      business.id,
      {
        actor: { type: "user", id: uid },
        action: "river_partner.toggle",
        target: paths.business(business.id),
        meta: { enabled },
      },
      now,
    );
  }
  return getRiverPartnerState(store, uid);
}
