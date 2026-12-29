import request from "supertest";
import { describe, expect, it } from "vitest";
import { auth, makeApps, starterId } from "./helpers.js";

describe("staff links (no account)", () => {
  it("gives queue-only access to one shop and can be reset or turned off", async () => {
    const ctx = makeApps();
    const shop = (await request(ctx.app).post("/businesses").set(auth("owner")).send({ name: "Link Wash" })).body.data.id as string;
    const other = (await request(ctx.app).post("/businesses").set(auth("other")).send({ name: "Other Wash" })).body.data.id as string;
    expect((await request(ctx.app).post(`/businesses/${shop}/staff-links`).set(auth("other")).send({ name: "X" })).status).toBe(403);
    const created = await request(ctx.app).post(`/businesses/${shop}/staff-links`).set(auth("owner")).send({ name: "Jun" });
    expect(created.status).toBe(201);
    const token = created.body.data.token as string;
    expect(token.length).toBeGreaterThanOrEqual(32);
    const L = { "x-staff-link": token };

    const who = await request(ctx.app).get("/public/staff-link").set(L);
    expect(who.status).toBe(200);
    expect(who.body.data.business.id).toBe(shop);
    expect(who.body.data.business.role).toBe("staff");

    // Allowed: shop, services, queue, walk-in.
    expect((await request(ctx.app).get(`/businesses/${shop}`).set(L)).status).toBe(200);
    expect((await request(ctx.app).get(`/businesses/${shop}/queue`).set(L)).status).toBe(200);
    const walkIn = await request(ctx.app).post(`/businesses/${shop}/queue`).set(L).send({ serviceIds: [await starterId(ctx.app, shop)] });
    expect(walkIn.status).toBe(201);
    // Not allowed: sales, settings, billing, members, other shops.
    for (const p of ["sales", "sales/summary", "billing", "members", "staff-links", "finance/week"]) {
      expect((await request(ctx.app).get(`/businesses/${shop}/${p}`).set(L)).status).toBe(403);
    }
    expect((await request(ctx.app).patch(`/businesses/${shop}`).set(L).send({ name: "Hacked" })).status).toBe(403);
    expect((await request(ctx.app).get(`/businesses/${other}/queue`).set(L)).status).toBe(403);
    expect((await request(ctx.app).get("/me").set(L)).status).toBe(403);
    expect((await request(ctx.app).get(`/businesses/${shop}/queue`).set({ "x-staff-link": "x".repeat(40) })).status).toBe(401);

    // Reset: old token stops, new works.
    const reset = await request(ctx.app).post(`/businesses/${shop}/staff-links/${created.body.data.id}/reset`).set(auth("owner"));
    expect(reset.status).toBe(200);
    expect((await request(ctx.app).get(`/businesses/${shop}/queue`).set(L)).status).toBe(401);
    const L2 = { "x-staff-link": reset.body.data.token as string };
    expect((await request(ctx.app).get(`/businesses/${shop}/queue`).set(L2)).status).toBe(200);
    // Turn off.
    expect((await request(ctx.app).delete(`/businesses/${shop}/staff-links/${created.body.data.id}`).set(auth("owner"))).status).toBe(204);
    expect((await request(ctx.app).get(`/businesses/${shop}/queue`).set(L2)).status).toBe(401);
    expect((await request(ctx.app).get("/public/staff-link").set(L2)).status).toBe(404);
  });

  it("scopes /staff/me/sales strictly to the staff link and attributes walk-in completions", async () => {
    const ctx = makeApps();
    const shop = (await request(ctx.app).post("/businesses").set(auth("owner")).send({ name: "Detail Lab" })).body.data.id as string;
    await request(ctx.app).put(`/businesses/${shop}/plan`).set(auth("owner", true)).send({ plan: "paid" });
    const svcId = await starterId(ctx.app, shop);

    const jun = (await request(ctx.app).post(`/businesses/${shop}/staff-links`).set(auth("owner")).send({ name: "Jun" })).body.data;
    const rico = (await request(ctx.app).post(`/businesses/${shop}/staff-links`).set(auth("owner")).send({ name: "Rico" })).body.data;
    const LJ = { "x-staff-link": jun.token as string };
    const LR = { "x-staff-link": rico.token as string };

    // Auto-seed bays on owner's first open so Jun has an assigned bay.
    const bays = (await request(ctx.app).get(`/businesses/${shop}/bays`).set(auth("owner"))).body.data as { id: string; staffId: string | null }[];
    const junBay = bays.find((b) => b.staffId === `link:${jun.id}`);
    expect(junBay).toBeTruthy();

    const who = await request(ctx.app).get("/public/staff-link").set(LJ);
    expect(who.status).toBe(200);
    expect(who.body.data.linkId).toBe(jun.id);
    expect(who.body.data.staffId).toBe(`link:${jun.id}`);
    expect(who.body.data.bay?.id).toBe(junBay?.id);

    // Jun starts a walk-in and completes it directly from in_bay -> paid.
    const q = (await request(ctx.app).post(`/businesses/${shop}/queue`).set(LJ).send({ serviceIds: [svcId], vehicleSize: "medium", bayId: junBay?.id })).body.data;
    expect((await request(ctx.app).patch(`/businesses/${shop}/queue/${q.id}`).set(LJ).send({ status: "in_bay", bayId: junBay?.id })).status).toBe(200);
    const done = await request(ctx.app).patch(`/businesses/${shop}/queue/${q.id}`).set(LJ).send({
      status: "paid",
      sale: { amountCentavos: 35000, method: "cash" },
    });
    expect(done.status).toBe(200);
    expect(done.body.sale.staffId).toBe(`link:${jun.id}`);

    // Rico records a different sale, and owner records an unattributed sale.
    expect((await request(ctx.app).post(`/businesses/${shop}/sales`).set(LR).send({ amountCentavos: 50000, method: "cash" })).status).toBe(201);
    expect((await request(ctx.app).post(`/businesses/${shop}/sales`).set(auth("owner")).send({ amountCentavos: 90000, method: "cash" })).status).toBe(201);

    // Attempting to pass Rico's staffId on POST /sales is stripped and always stamped to Jun.
    const forged = await request(ctx.app).post(`/businesses/${shop}/sales`).set(LJ).send({ amountCentavos: 10000, method: "cash", staffId: `link:${rico.id}` });
    expect(forged.status).toBe(201);
    expect(forged.body.data.staffId).toBe(`link:${jun.id}`);

    // Jun sees ONLY Jun's ₱350 sale on /staff/me/sales.
    const junSales = await request(ctx.app).get(`/businesses/${shop}/staff/me/sales`).set(LJ);
    expect(junSales.status).toBe(200);
    expect(junSales.body.data.staffId).toBe(`link:${jun.id}`);
    expect(junSales.body.data.totalCentavos).toBe(45000);
    expect(junSales.body.data.cars).toBe(2);
    expect(junSales.body.data.rows).toHaveLength(2);
    expect(junSales.body.data.week.days).toHaveLength(7);

    // Rico sees ONLY Rico's ₱500 sale.
    const ricoSales = await request(ctx.app).get(`/businesses/${shop}/staff/me/sales`).set(LR);
    expect(ricoSales.status).toBe(200);
    expect(ricoSales.body.data.totalCentavos).toBe(50000);
    expect(ricoSales.body.data.cars).toBe(1);

    // Staff links still cannot read full shop sales or e-wallet.
    expect((await request(ctx.app).get(`/businesses/${shop}/sales`).set(LJ)).status).toBe(403);
    expect((await request(ctx.app).get(`/businesses/${shop}/e-wallet`).set(LJ)).status).toBe(403);
  });
});
