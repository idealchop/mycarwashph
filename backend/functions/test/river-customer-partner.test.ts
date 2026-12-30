import { describe, expect, it, afterEach } from "vitest";
import { MemoryStore } from "../src/store/memory-store.js";
import { setPlanGating } from "../src/config/plan-gating.js";
import { createQueueItem, isRiverSource, PARTNER_WALKINS_PER_DAY, WALKIN_LIMIT_MESSAGE } from "../src/services/queue-service.js";
import { listSales, recordSale } from "../src/services/sales-service.js";
import { paths } from "../src/services/paths.js";

describe("Carwash River vs Owner customer indicator & Partner unlimited River customers", () => {
  afterEach(() => {
    setPlanGating(null);
  });

  it("classifies only explicit River Mobile sources as River App customers", () => {
    for (const s of ["river_mobile", "river", "river_mobile_api", "river-mobile"]) {
      expect(isRiverSource(s)).toBe(true);
    }
    for (const s of [undefined, null, "", "online_link", "qr", "online", "staff", "walk-in"]) {
      expect(isRiverSource(s)).toBe(false);
    }
  });

  it("enforces Partner 10/day cap on owner walk-ins while allowing River/booking queue items after 10 walk-ins", async () => {
    setPlanGating(true);
    const store = new MemoryStore();
    const businessId = "shop-1";
    const now = new Date("2026-12-30T04:00:00.000Z");
    const actor = { type: "user" as const, id: "owner-1" };

    for (let i = 0; i < PARTNER_WALKINS_PER_DAY; i++) {
      await createQueueItem(
        store,
        businessId,
        {
          source: "staff",
          bookingId: null,
          customerId: null,
          customerName: `Walk-in ${i + 1}`,
          vehicleSize: "medium",
          serviceIds: [],
          notes: null,
        },
        actor,
        now,
        "partner",
      );
    }

    await expect(
      createQueueItem(
        store,
        businessId,
        {
          source: "staff",
          bookingId: null,
          customerId: null,
          customerName: "Walk-in 11",
          vehicleSize: "medium",
          serviceIds: [],
          notes: null,
        },
        actor,
        now,
        "partner",
      ),
    ).rejects.toThrow(WALKIN_LIMIT_MESSAGE);
    expect(WALKIN_LIMIT_MESSAGE.toLowerCase()).toContain("river customers are unlimited");

    const riverItem = await createQueueItem(
      store,
      businessId,
      {
        source: "booking",
        bookingId: "booking-river-1",
        customerId: null,
        customerName: "River Customer",
        vehicleSize: "medium",
        serviceIds: [],
        notes: null,
      },
      actor,
      now,
      "partner",
    );
    expect(riverItem.bookingId).toBe("booking-river-1");
  });

  it("enriches sales with isRiverCustomer from linked booking source", async () => {
    const store = new MemoryStore();
    const businessId = "shop-1";
    const now = new Date("2026-12-30T05:00:00.000Z");

    await store.create(paths.booking(businessId, "b-river"), {
      source: "river_mobile",
      status: "completed",
      reference: "RV-1",
    });
    await store.create(paths.booking(businessId, "b-qr"), {
      source: "online_link",
      status: "completed",
      reference: "QR-1",
    });

    await recordSale(store, businessId, { bookingId: "b-river", amountCentavos: 25000, method: "cash", customerName: "River User" }, "owner-1", now);
    await recordSale(store, businessId, { bookingId: "b-qr", amountCentavos: 25000, method: "cash", customerName: "QR User" }, "owner-1", now);
    await recordSale(store, businessId, { amountCentavos: 20000, method: "cash", customerName: "Walk-in User" }, "owner-1", now);

    const sales = await listSales(store, businessId);
    const byName = new Map(sales.map((s) => [s.customerName, s]));
    expect(byName.get("River User")?.isRiverCustomer).toBe(true);
    expect(byName.get("QR User")?.isRiverCustomer).toBe(false);
    expect(byName.get("Walk-in User")?.isRiverCustomer).toBe(false);
  });
});
