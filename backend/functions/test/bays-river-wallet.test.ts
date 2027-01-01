import request from "supertest";
import { describe, expect, it } from "vitest";
import { auth, makeApps } from "./helpers.js";

describe("bays auto-seeding, staff photos, River Partner & E-wallet", () => {
  it("auto-seeds one bay per active staff member once, preserves deletions, and enforces one bay per staff", async () => {
    const { app } = makeApps();
    const created = await request(app).post("/businesses").set(auth("owner-bay")).send({ name: "Shine QC" });
    const id = created.body.data.id as string;
    await request(app).put(`/businesses/${id}/plan`).set(auth("owner-bay", true)).send({ plan: "paid" });

    const s1 = await request(app).post(`/businesses/${id}/staff-links`).set(auth("owner-bay")).send({ name: "Jun" });
    const s2 = await request(app).post(`/businesses/${id}/staff-links`).set(auth("owner-bay")).send({ name: "Carlo" });
    expect(s1.status).toBe(201);
    expect(s2.status).toBe(201);

    // First GET /bays by owner auto-creates 2 bays
    const seeded = await request(app).get(`/businesses/${id}/bays`).set(auth("owner-bay"));
    expect(seeded.status).toBe(200);
    expect(seeded.body.data).toHaveLength(2);
    expect(seeded.body.data[0].staffId).toBeTruthy();

    // Safe staff directory never leaks tokens
    const staffDir = await request(app).get(`/businesses/${id}/bays/staff`).set(auth("owner-bay"));
    expect(staffDir.status).toBe(200);
    expect(JSON.stringify(staffDir.body.data)).not.toContain(s1.body.data.token);

    // Update staff photo
    const staffId = seeded.body.data[0].staffId as string;
    const photoRes = await request(app)
      .patch(`/businesses/${id}/bays/staff/photo`)
      .set(auth("owner-bay"))
      .send({ staffId, photoUrl: "https://example.com/jun.jpg" });
    expect(photoRes.status).toBe(200);
    expect(photoRes.body.data.photoUrl).toBe("https://example.com/jun.jpg");

    // Reassigning staffId to bay 2 clears bay 1
    const bay1Id = seeded.body.data[0].id as string;
    const bay2Id = seeded.body.data[1].id as string;
    const move = await request(app)
      .patch(`/businesses/${id}/bays/${bay2Id}`)
      .set(auth("owner-bay"))
      .send({ staffId });
    expect(move.status).toBe(200);
    const afterMove = await request(app).get(`/businesses/${id}/bays`).set(auth("owner-bay"));
    expect(afterMove.body.data.find((b: { id: string }) => b.id === bay1Id).staffId).toBeNull();
    expect(afterMove.body.data.find((b: { id: string }) => b.id === bay2Id).staffId).toBe(staffId);

    // Staff link can toggle bay occupancy but cannot delete bay
    const staffToken = s1.body.data.token as string;
    const toggle = await request(app)
      .post(`/businesses/${id}/bays/${bay2Id}/toggle`)
      .set("X-Staff-Link", staffToken)
      .send({ hasCustomer: true });
    expect(toggle.status).toBe(200);
    expect(toggle.body.data.hasCustomer).toBe(true);
    expect(toggle.body.data.occupiedAt).toBeTruthy();

    const staffDel = await request(app)
      .delete(`/businesses/${id}/bays/${bay1Id}`)
      .set("X-Staff-Link", staffToken);
    expect(staffDel.status).toBe(403);

    // Owner deletes both bays; next GET does NOT re-seed them
    expect((await request(app).delete(`/businesses/${id}/bays/${bay1Id}`).set(auth("owner-bay"))).status).toBe(204);
    expect((await request(app).delete(`/businesses/${id}/bays/${bay2Id}`).set(auth("owner-bay"))).status).toBe(204);
    const empty = await request(app).get(`/businesses/${id}/bays`).set(auth("owner-bay"));
    expect(empty.body.data).toHaveLength(0);
  });

  it("toggles River Partner across all owned shops, inherits on new shops, and gates per-location E-wallet", async () => {
    const { app } = makeApps();
    const a = await request(app).post("/businesses").set(auth("owner-rp")).send({ name: "Branch A" });
    const b = await request(app).post("/businesses").set(auth("owner-rp")).send({ name: "Branch B" });
    const idA = a.body.data.id as string;
    const idB = b.body.data.id as string;

    // New shops start with River Partner ON, so the E-wallet is available right away.
    expect(a.body.data.riverMobile.listed).toBe(true);
    expect(b.body.data.riverMobile.listed).toBe(true);
    const defaultState = await request(app).get("/me/river-partner").set(auth("owner-rp"));
    expect(defaultState.body.data.enabled).toBe(true);

    // Owner turns River Partner off: explicit false still blocks the E-wallet.
    await request(app).post("/me/river-partner").set(auth("owner-rp")).send({ enabled: false });
    const blockedLoad = await request(app)
      .post(`/businesses/${idA}/e-wallet/load`)
      .set(auth("owner-rp"))
      .send({ amountCentavos: 50_000, method: "GCash" });
    expect(blockedLoad.status).toBe(400);

    // Turn on River Partner for owner
    const on = await request(app).post("/me/river-partner").set(auth("owner-rp")).send({ enabled: true });
    expect(on.status).toBe(200);
    expect(on.body.data.enabled).toBe(true);
    expect(on.body.data.locations).toHaveLength(2);
    expect(on.body.data.locations.every((l: { listed: boolean }) => l.listed)).toBe(true);

    // New branch inherits River Partner = true
    const c = await request(app).post("/businesses").set(auth("owner-rp")).send({ name: "Branch C" });
    expect(c.body.data.riverMobile.listed).toBe(true);

    // E-wallet load + cancel work on Branch A (per-location, starts at 0)
    const load = await request(app)
      .post(`/businesses/${idA}/e-wallet/load`)
      .set(auth("owner-rp"))
      .send({ amountCentavos: 100_000, method: "GCash" });
    expect(load.status).toBe(201);
    expect(load.body.data.wallet.balanceCentavos).toBe(0);
    expect(load.body.data.transaction.status).toBe("pending");

    // Withdraw > available balance is rejected
    const overWithdraw = await request(app)
      .post(`/businesses/${idA}/e-wallet/withdraw`)
      .set(auth("owner-rp"))
      .send({ amountCentavos: 50_000, method: "GCash", accountName: "Jimboy", accountNumber: "09171234567" });
    expect(overWithdraw.status).toBe(400);

    // Cancel pending load
    const txId = load.body.data.transaction.id as string;
    const cancel = await request(app)
      .post(`/businesses/${idA}/e-wallet/transactions/${txId}/cancel`)
      .set(auth("owner-rp"));
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.transactions[0].status).toBe("cancelled");

    // Branch B has its own empty wallet
    const wB = await request(app).get(`/businesses/${idB}/e-wallet`).set(auth("owner-rp"));
    expect(wB.status).toBe(200);
    expect(wB.body.data.transactions).toHaveLength(0);
  });
});
