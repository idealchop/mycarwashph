import request from "supertest";
import { describe, expect, it } from "vitest";
import { setPlanGating } from "../src/config/plan-gating.js";
import { addMember, auth, makeApps, starterId } from "./helpers.js";

describe("PATCH keeps fields it was not sent", () => {
  it("a bare { active } on a service keeps its prices, River Mobile flag and category", async () => {
    const { app } = makeApps();
    const shop = (await request(app).post("/businesses").set(auth("owner")).send({ name: "A Wash" })).body.data.id as string;
    const made = await request(app).post(`/businesses/${shop}/services`).set(auth("owner")).send({ name: "Test", category: "interior", pricesBySize: { small: 10000, large: 15000 }, listedOnRiverMobile: true });
    expect(made.status).toBe(201);
    const id = made.body.data.id as string;
    const off = await request(app).patch(`/businesses/${shop}/services/${id}`).set(auth("owner")).send({ active: false });
    expect(off.status).toBe(200);
    expect(off.body.data).toMatchObject({ active: false, listedOnRiverMobile: true, category: "interior", pricesBySize: { small: 10000, large: 15000 } });
    const rename = await request(app).patch(`/businesses/${shop}/services/${id}`).set(auth("owner")).send({ name: "Renamed" });
    expect(rename.body.data).toMatchObject({ name: "Renamed", active: false, listedOnRiverMobile: true, pricesBySize: { small: 10000, large: 15000 } });
    const list = (await request(app).get(`/businesses/${shop}/services`).set(auth("owner"))).body.data as { id: string; pricesBySize: object }[];
    expect(list.find((s) => s.id === id)?.pricesBySize).toEqual({ small: 10000, large: 15000 });
  });

  it("a bare { active } on a bay keeps its name and sort order", async () => {
    setPlanGating(false); // bays are Paid-only while gating is on; gating is off on dev and prod
    const { app } = makeApps();
    const shop = (await request(app).post("/businesses").set(auth("owner")).send({ name: "A Wash" })).body.data.id as string;
    const bay = (await request(app).post(`/businesses/${shop}/bays`).set(auth("owner")).send({ name: "Bay 7", sortOrder: 7 })).body.data.id as string;
    const res = await request(app).patch(`/businesses/${shop}/bays/${bay}`).set(auth("owner")).send({ active: false });
    expect(res.body.data).toMatchObject({ name: "Bay 7", sortOrder: 7, active: false });
  });
});

describe("Scan: the customer's typed ticket code", () => {
  async function setup(role: "owner" | "staff" = "staff") {
    const ctx = makeApps();
    const { app } = ctx;
    const shop = (await request(app).post("/businesses").set(auth("owner")).send({ name: "A Wash" })).body.data.id as string;
    await addMember(ctx.deps.store, shop, "sam", role);
    const other = (await request(app).post("/businesses").set(auth("bob")).send({ name: "B Wash" })).body.data.id as string;
    const svc = await starterId(app, shop, "owner");
    const book = async () => (await request(app).post(`/public/shops/${shop}/bookings`).send({ serviceIds: [svc], vehicleSize: "small", name: "Ana" })).body.data as { bookingId: string; checkIn: { code: string } };
    return { app, shop, other, book };
  }

  it("verifies an accepted booking by its 8-character code (any case), once", async () => {
    const { app, shop, book } = await setup();
    const b = await book();
    const early = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: b.checkIn.code });
    expect(early.status).toBe(422); // not accepted yet: no match
    await request(app).post(`/businesses/${shop}/bookings/${b.bookingId}/accept`).set(auth("sam"));
    const ok = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: ` ${b.checkIn.code.toLowerCase()} ` });
    expect(ok.status).toBe(200);
    expect(ok.body.data.booking.id).toBe(b.bookingId);
    expect(ok.body.data.booking.verifyCodeHash).toBeUndefined();
    const again = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: b.checkIn.code });
    expect(again.status).toBe(422); // already checked in: no longer among accepted
  });

  it("a wrong code, another shop's code and a short code never verify", async () => {
    const { app, shop, other, book } = await setup();
    const b = await book();
    await request(app).post(`/businesses/${shop}/bookings/${b.bookingId}/accept`).set(auth("sam"));
    const wrong = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: "AAAAAAAA" });
    expect(wrong.status).toBe(422);
    const cross = await request(app).post(`/businesses/${other}/bookings/verify`).set(auth("bob")).send({ payload: b.checkIn.code });
    expect(cross.status).toBe(422);
    const short = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: "ABC" });
    expect(short.status).toBe(400);
  });

  it("the full QR payload still works", async () => {
    const { app, shop, book } = await setup();
    const b = await book();
    await request(app).post(`/businesses/${shop}/bookings/${b.bookingId}/accept`).set(auth("sam"));
    const ok = await request(app).post(`/businesses/${shop}/bookings/verify`).set(auth("sam")).send({ payload: `MCW1.${shop}.${b.bookingId}.${b.checkIn.code}` });
    expect(ok.status).toBe(200);
  });
});
