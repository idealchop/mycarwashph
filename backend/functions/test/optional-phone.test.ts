import { describe, expect, it } from "vitest";
import { v1CreateBookingSchema, v1CreateOrderSchema } from "../src/models/schemas.js";

const endpoints = [
  {
    name: "bookings",
    parse(customer: Record<string, unknown>) {
      return v1CreateBookingSchema.safeParse({
        shopId: "shop1", serviceIds: ["wash"], vehicleSize: "medium",
        slotStart: "2027-01-03T10:00:00+08:00", customer,
      });
    },
  },
  {
    name: "orders",
    parse(customer: Record<string, unknown>) {
      return v1CreateOrderSchema.safeParse({
        shopId: "shop1", kind: "booking", source: "river_mobile", lines: [{ id: "wash" }],
        slot: { start: "2027-01-03T10:00:00+08:00" }, vehicleSize: "medium", customer,
      });
    },
  },
];

describe.each(endpoints)("River carwash optional customer phone: $name", ({ parse }) => {
  const customer = { ref: "cust_ref_123456", name: "Ana Santos" };

  it.each([undefined, null, ""])("accepts a customer without a phone (%j)", (phoneE164) => {
    const parsed = parse(phoneE164 === undefined ? customer : { ...customer, phoneE164 });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.customer.phoneE164).toBeUndefined();
  });

  it("preserves a supplied phone", () => {
    const parsed = parse({ ...customer, phoneE164: "+639171234567" });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.customer.phoneE164).toBe("+639171234567");
  });

  it.each(["123", "not a phone", 9171234567, false, {}, []])("rejects malformed phone %j", (phoneE164) => {
    expect(parse({ ...customer, phoneE164 }).success).toBe(false);
  });
});
