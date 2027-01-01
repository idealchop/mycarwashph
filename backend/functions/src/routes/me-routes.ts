import { Router } from "express";
import type { Deps } from "../deps.js";
import { getUser } from "../middleware/context.js";
import { validateBody } from "../middleware/validate.js";
import { createBusinessSchema, riverPartnerToggleSchema } from "../models/schemas.js";
import { createBusiness, getRiverPartnerState, listMyBusinesses, setRiverPartnerForOwner } from "../services/businesses-service.js";
import { acceptInvite, getInvitePreview } from "../services/invites-service.js";

/** Routes about the signed-in user (no business scope yet). */
export function meRoutes(deps: Deps) {
  const r = Router();

  r.get("/me", async (_req, res) => {
    const user = getUser(res);
    const businesses = await listMyBusinesses(deps.store, user.uid);
    res.json({
      user: { uid: user.uid, phoneNumber: user.phoneNumber ?? null, email: user.email ?? null, name: user.name ?? null },
      businesses: businesses.map(({ business, role }) => ({
        id: business.id,
        name: business.name,
        plan: business.plan,
        planStatus: business.planStatus,
        role,
        address: business.address ?? null,
        location: business.location ?? null,
        phoneE164: business.phoneE164 ?? null,
        riverMobileListed: business.riverMobile?.listed !== false,
        settings: business.settings ?? { dailyTargetCentavos: null },
        photoUrls: business.photoUrls ?? [],
        logoUrl: business.logoUrl ?? null,
        hours: business.hours ?? null,
        billing: business.billing ?? null,
      })),
    });
  });

  r.get("/me/river-partner", async (_req, res) => {
    res.json({ data: await getRiverPartnerState(deps.store, getUser(res).uid) });
  });

  r.post("/me/river-partner", validateBody(riverPartnerToggleSchema), async (req, res) => {
    res.json({ data: await setRiverPartnerForOwner(deps.store, getUser(res).uid, req.body.enabled, deps.now()) });
  });

  r.get("/businesses", async (_req, res) => {
    const businesses = await listMyBusinesses(deps.store, getUser(res).uid);
    res.json({ data: businesses.map(({ business, role }) => ({ ...business, role })) });
  });

  r.post("/businesses", validateBody(createBusinessSchema), async (req, res) => {
    const { business, member } = await createBusiness(deps.store, getUser(res), req.body, deps.now());
    res.status(201).json({ data: business, membership: { role: member.role } });
  });

  r.get("/invites/:inviteId", async (req, res) => {
    res.json({ data: await getInvitePreview(deps.store, req.params.inviteId!) });
  });

  r.post("/invites/:inviteId/accept", async (req, res) => {
    const result = await acceptInvite(deps.store, req.params.inviteId!, getUser(res), deps.now());
    res.json({ data: result });
  });

  return r;
}
