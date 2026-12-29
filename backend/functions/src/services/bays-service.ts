import { badRequest, notFound } from "../lib/errors.js";
import type { Bay, Business, Member, Role } from "../models/types.js";
import type { Doc, DocStore } from "../store/doc-store.js";
import { writeAudit } from "./audit-service.js";
import { paths } from "./paths.js";
import { listStaffLinks, type StaffLink } from "./staff-links-service.js";

export interface BayStaffMember {
  id: string;
  kind: "link" | "member";
  name: string;
  role: Role;
  photoUrl: string | null;
}

/**
 * Safe staff directory for Bays: active staff_links (never exposing tokens) + active members.
 */
export async function listBayStaff(store: DocStore, businessId: string): Promise<BayStaffMember[]> {
  const [links, members] = await Promise.all([
    listStaffLinks(store, businessId),
    store.list<Member>(paths.members(businessId)),
  ]);
  const out: BayStaffMember[] = [];
  for (const l of links) {
    out.push({
      id: `link:${l.id}`,
      kind: "link",
      name: l.name,
      role: "staff",
      photoUrl: l.photoUrl ?? null,
    });
  }
  for (const m of members) {
    if (m.status !== "active") continue;
    out.push({
      id: `member:${m.id}`,
      kind: "member",
      name: m.displayName?.trim() || m.phoneE164 || m.email || (m.role === "owner" ? "Owner" : "Staff"),
      role: m.role,
      photoUrl: m.photoUrl ?? null,
    });
  }
  return out;
}

async function assertValidStaffId(store: DocStore, businessId: string, staffId: string) {
  const [kind, rawId] = staffId.split(":");
  if (kind === "link" && rawId) {
    const link = await store.get<StaffLink>(paths.staffLink(businessId, rawId));
    if (!link || !link.active) throw badRequest("That staff member is no longer active in this shop.");
    return;
  }
  if (kind === "member" && rawId) {
    const member = await store.get<Member>(paths.member(businessId, rawId));
    if (!member || member.status !== "active") throw badRequest("That staff member is no longer active in this shop.");
    return;
  }
  throw badRequest("Invalid staff member.");
}

/**
 * Lists bays for one shop. On the owner's first open of a location with no bays yet,
 * automatically creates one available bay per active staff member (staff links + active staff members)
 * and marks `baysSeededAt` so existing bays are preserved and deleted bays stay deleted.
 */
export async function listBays(
  store: DocStore,
  business: Doc<Business>,
  actorUid: string,
  actorRole: Role,
  now: Date,
): Promise<Doc<Bay>[]> {
  const existing = await store.list<Bay>(paths.bays(business.id), { orderBy: { field: "sortOrder" } });
  if (actorRole !== "owner" || business.baysSeededAt) return existing;

  const at = now.toISOString();
  if (existing.length > 0) {
    await store.update(paths.business(business.id), { baysSeededAt: at, updatedAt: at });
    return existing;
  }

  const allStaff = await listBayStaff(store, business.id);
  const activeStaff = allStaff.filter((s) => s.role === "staff");
  if (activeStaff.length === 0) return existing;

  const created: Doc<Bay>[] = [];
  await store.runTransaction(async (tx) => {
    const fresh = await tx.get<Business>(paths.business(business.id));
    if (!fresh || fresh.baysSeededAt) return;
    tx.update(paths.business(business.id), { baysSeededAt: at, updatedAt: at });
    activeStaff.forEach((s, idx) => {
      const id = store.newId();
      const bay: Bay = {
        name: `Bay ${idx + 1}`,
        active: true,
        sortOrder: idx,
        staffId: s.id,
        notes: null,
        hasCustomer: false,
        occupiedAt: null,
        createdAt: at,
        updatedAt: at,
      };
      tx.create(paths.bay(business.id, id), { ...bay });
      created.push({ ...bay, id });
    });
    await writeAudit(
      store,
      business.id,
      {
        actor: { type: "user", id: actorUid },
        action: "bay.auto_seed",
        target: paths.bays(business.id),
        meta: { count: activeStaff.length },
      },
      now,
      tx,
    );
  });

  if (created.length > 0) return created;
  return store.list<Bay>(paths.bays(business.id), { orderBy: { field: "sortOrder" } });
}

export async function createBay(
  store: DocStore,
  business: Doc<Business>,
  input: { name: string; active?: boolean; sortOrder?: number; staffId?: string | null; notes?: string | null; hasCustomer?: boolean },
  actorUid: string,
  now: Date,
): Promise<Doc<Bay>> {
  if (input.staffId) await assertValidStaffId(store, business.id, input.staffId);
  const existing = await store.list<Bay>(paths.bays(business.id), { orderBy: { field: "sortOrder" } });
  const nextSort = input.sortOrder ?? existing.reduce((m, b) => Math.max(m, b.sortOrder + 1), 0);
  const at = now.toISOString();
  const id = store.newId();
  const hasCustomer = input.hasCustomer === true;
  const bay: Bay = {
    name: input.name.trim(),
    active: input.active ?? true,
    sortOrder: nextSort,
    staffId: input.staffId ?? null,
    notes: input.notes?.trim() || null,
    hasCustomer,
    occupiedAt: hasCustomer ? at : null,
    createdAt: at,
    updatedAt: at,
  };

  // One bay per staff member: clear previous holder if assigning someone.
  const previousHolders = input.staffId ? existing.filter((b) => b.staffId === input.staffId) : [];
  await store.runTransaction(async (tx) => {
    for (const prev of previousHolders) {
      tx.update(paths.bay(business.id, prev.id), { staffId: null, updatedAt: at });
    }
    tx.create(paths.bay(business.id, id), { ...bay });
    if (!business.baysSeededAt) {
      tx.update(paths.business(business.id), { baysSeededAt: at, updatedAt: at });
    }
    await writeAudit(store, business.id, { actor: { type: "user", id: actorUid }, action: "bay.create", target: paths.bay(business.id, id), meta: null }, now, tx);
  });
  return { ...bay, id };
}

export async function updateBay(
  store: DocStore,
  businessId: string,
  bayId: string,
  patch: Partial<Pick<Bay, "name" | "active" | "sortOrder" | "staffId" | "notes" | "hasCustomer">>,
  actorUid: string,
  now: Date,
): Promise<Doc<Bay>> {
  const targetPath = paths.bay(businessId, bayId);
  const existing = await store.get<Bay>(targetPath);
  if (!existing) throw notFound("Bay not found.");

  if (patch.staffId) await assertValidStaffId(store, businessId, patch.staffId);
  const at = now.toISOString();
  const update: Partial<Bay> = { updatedAt: at };
  if (patch.name !== undefined) update.name = patch.name.trim();
  if (patch.active !== undefined) update.active = patch.active;
  if (patch.sortOrder !== undefined) update.sortOrder = patch.sortOrder;
  if (patch.staffId !== undefined) update.staffId = patch.staffId;
  if (patch.notes !== undefined) update.notes = patch.notes?.trim() || null;
  if (patch.hasCustomer !== undefined && patch.hasCustomer !== Boolean(existing.hasCustomer)) {
    update.hasCustomer = patch.hasCustomer;
    update.occupiedAt = patch.hasCustomer ? at : null;
  }

  const all = patch.staffId ? await store.list<Bay>(paths.bays(businessId)) : [];
  const previousHolders = patch.staffId ? all.filter((b) => b.id !== bayId && b.staffId === patch.staffId) : [];

  await store.runTransaction(async (tx) => {
    for (const prev of previousHolders) {
      tx.update(paths.bay(businessId, prev.id), { staffId: null, updatedAt: at });
    }
    tx.update(targetPath, update);
    await writeAudit(
      store,
      businessId,
      { actor: { type: "user", id: actorUid }, action: "bay.update", target: targetPath, meta: { fields: Object.keys(patch) } },
      now,
      tx,
    );
  });

  return { ...existing, ...update };
}

export async function toggleBayCustomer(
  store: DocStore,
  businessId: string,
  bayId: string,
  hasCustomer: boolean,
  actorUid: string,
  now: Date,
): Promise<Doc<Bay>> {
  const targetPath = paths.bay(businessId, bayId);
  const existing = await store.get<Bay>(targetPath);
  if (!existing) throw notFound("Bay not found.");
  const at = now.toISOString();
  const update: Partial<Bay> = {
    hasCustomer,
    occupiedAt: hasCustomer ? (existing.hasCustomer && existing.occupiedAt ? existing.occupiedAt : at) : null,
    updatedAt: at,
  };
  await store.update(targetPath, update);
  await writeAudit(
    store,
    businessId,
    { actor: { type: "user", id: actorUid }, action: "bay.toggle_customer", target: targetPath, meta: { hasCustomer } },
    now,
  );
  return { ...existing, ...update };
}

export async function deleteBay(
  store: DocStore,
  business: Doc<Business>,
  bayId: string,
  actorUid: string,
  now: Date,
): Promise<void> {
  const targetPath = paths.bay(business.id, bayId);
  const existing = await store.get<Bay>(targetPath);
  if (!existing) throw notFound("Bay not found.");
  const at = now.toISOString();
  await store.delete(targetPath);
  if (!business.baysSeededAt) {
    await store.update(paths.business(business.id), { baysSeededAt: at, updatedAt: at });
  }
  await writeAudit(
    store,
    business.id,
    { actor: { type: "user", id: actorUid }, action: "bay.delete", target: targetPath, meta: { name: existing.name } },
    now,
  );
}

export async function updateBayStaffPhoto(
  store: DocStore,
  businessId: string,
  staffId: string,
  photoUrl: string | null,
  actorUid: string,
  now: Date,
): Promise<{ id: string; photoUrl: string | null }> {
  const [kind, rawId] = staffId.split(":");
  const at = now.toISOString();
  if (kind === "link" && rawId) {
    const p = paths.staffLink(businessId, rawId);
    const link = await store.get<StaffLink>(p);
    if (!link || !link.active) throw notFound("Staff member not found.");
    await store.update(p, { photoUrl, updatedAt: at });
    await writeAudit(store, businessId, { actor: { type: "user", id: actorUid }, action: "staff.photo_update", target: p, meta: { hasPhoto: Boolean(photoUrl) } }, now);
    return { id: staffId, photoUrl };
  }
  if (kind === "member" && rawId) {
    const p = paths.member(businessId, rawId);
    const member = await store.get<Member>(p);
    if (!member || member.status !== "active") throw notFound("Staff member not found.");
    await store.update(p, { photoUrl, updatedAt: at });
    await writeAudit(store, businessId, { actor: { type: "user", id: actorUid }, action: "staff.photo_update", target: p, meta: { hasPhoto: Boolean(photoUrl) } }, now);
    return { id: staffId, photoUrl };
  }
  throw badRequest("Invalid staff member.");
}
