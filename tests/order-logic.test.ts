import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildOrder,
  coverageVerdict,
  initialMethod,
  minStartDate,
  offeredMethods,
  periodLabel,
} from "../src/components/forms/order-request/order-logic";

const form = (values: Record<string, string>) => ({
  get: (name: string) => values[name] ?? null,
});

test("order form: offered methods, the first method and the earliest start date", () => {
  assert.deepEqual(offeredMethods(undefined), []);
  assert.deepEqual(offeredMethods({ pickup: true, delivery: false }), [
    "pickup",
  ]);
  // الشحن لكل المملكة توصيل وإن لم تُفعَّل «توصيل» نفسها.
  assert.deepEqual(
    offeredMethods({ pickup: true, delivery: false, deliveryScope: "kingdom" }),
    ["pickup", "delivery"],
  );
  assert.equal(initialMethod(["pickup", "delivery"], "delivery"), "delivery");
  assert.equal(initialMethod(["pickup"], "delivery"), "pickup");
  assert.equal(initialMethod(["pickup", "delivery"], null), "");
  assert.equal(initialMethod([], null), "");
  assert.equal(minStartDate(false, "2026-12-31"), "2026-12-31");
  assert.equal(minStartDate(true, "2026-12-31"), "2027-01-01");
  assert.equal(minStartDate(true, "2028-02-28"), "2028-02-29");
});

test("order form: the delivery verdict covers list areas, map zones and the detected region", () => {
  const base = {
    method: "delivery",
    askArea: true,
    area: "",
    areaPicked: false,
    hasZones: false,
    hasCoords: false,
    detectedRegion: null,
    regionAreaCount: 0,
    zoneStatus: null,
  } as const;
  const v = (c: Partial<Parameters<typeof coverageVerdict>[0]>) =>
    coverageVerdict({ ...base, ...c });
  assert.deepEqual(v({}), { inside: false, outside: false });
  // «غير موجودة» في القائمة.
  assert.deepEqual(v({ area: "other" }), { inside: false, outside: true });
  // منطقة من القائمة مع موقع موثّق.
  assert.deepEqual(v({ area: "a1", hasCoords: true }), {
    inside: true,
    outside: false,
  });
  assert.deepEqual(v({ area: "a1" }), { inside: false, outside: false });
  // الموقع في منطقة إدارية لا نطاق للأسرة فيها.
  assert.deepEqual(
    v({ hasCoords: true, detectedRegion: "riyadh", regionAreaCount: 0 }),
    { inside: false, outside: true },
  );
  // ...إلا إن اختار العميل بنفسه، أو كانت للأسرة خريطة.
  assert.equal(
    v({ hasCoords: true, detectedRegion: "riyadh", areaPicked: true }).outside,
    false,
  );
  assert.equal(
    v({ hasCoords: true, detectedRegion: "riyadh", hasZones: true }).outside,
    false,
  );
  // الخريطة: الدبوس داخلها أو خارجها، والاختيار من القائمة يغلب «خارج».
  assert.deepEqual(v({ hasZones: true, zoneStatus: "inside" }), {
    inside: true,
    outside: false,
  });
  assert.deepEqual(v({ hasZones: true, zoneStatus: "outside" }), {
    inside: false,
    outside: true,
  });
  assert.equal(
    v({ hasZones: true, zoneStatus: "outside", area: "a1" }).outside,
    false,
  );
  // الخريطة بلا قائمة مناطق.
  assert.deepEqual(v({ askArea: false, zoneStatus: "outside" }), {
    inside: false,
    outside: true,
  });
  // التسليم المباشر لا يُحكم عليه.
  assert.deepEqual(
    v({ method: "pickup", askArea: false, zoneStatus: "outside" }),
    {
      inside: false,
      outside: false,
    },
  );
});

test("order form: the review payload and summary match what the form holds", () => {
  const values = {
    name: "سارة",
    phone: "+966500000001",
    quantity: "2",
    meal: "lunch",
    startDate: "2026-12-10",
    days: "3",
    endDate: "2026-12-20",
    notes: "بدون بصل",
    deliveryLocation: "حي النرجس",
  };
  const ctx = {
    productId: "p1",
    mode: "days",
    method: "delivery",
    askArea: true,
    area: "a1",
    deliveryAreas: [{ id: "a1", label: "شمال الرياض" }],
  };
  const { payload, summary } = buildOrder(form(values), ctx);
  assert.deepEqual(payload, {
    productId: "p1",
    name: "سارة",
    phone: "+966500000001",
    quantity: 2,
    meal: "lunch",
    startDate: "2026-12-10",
    days: 3,
    notes: "بدون بصل",
    fulfillment: "delivery",
    deliveryLocation: "حي النرجس",
    deliveryArea: "a1",
  });
  assert.equal(summary.period, "3 أيام");
  assert.equal(summary.deliveryArea, "شمال الرياض");
  assert.equal(summary.deliveryLocation, "حي النرجس");
  // المدة: أسبوع وشهر وحتى تاريخ، والعرض يحدد الوجبة.
  assert.equal(
    buildOrder(form(values), { ...ctx, mode: "week" }).payload.days,
    7,
  );
  assert.equal(
    buildOrder(form(values), { ...ctx, mode: "month" }).payload.days,
    30,
  );
  const until = buildOrder(form(values), {
    ...ctx,
    mode: "endDate",
    offerId: "o1",
    offerMeal: "dinner",
  });
  assert.equal(until.payload.endDate, "2026-12-20");
  assert.equal("days" in until.payload, false);
  assert.equal(until.payload.offerId, "o1");
  assert.equal(until.payload.meal, "dinner");
  assert.equal(until.summary.period, "حتى 2026-12-20");
  // التسليم المباشر: لا موقع ولا منطقة.
  const pickup = buildOrder(form(values), {
    ...ctx,
    method: "pickup",
    askArea: false,
  });
  assert.equal("deliveryLocation" in pickup.payload, false);
  assert.equal("deliveryArea" in pickup.payload, false);
  assert.equal(pickup.summary.deliveryLocation, undefined);
  // بلا طرق استلام.
  assert.equal(
    "fulfillment" in
      buildOrder(form(values), { ...ctx, method: "", askArea: false }).payload,
    false,
  );
  assert.equal(periodLabel({ days: 1 }), "يوم واحد");
  assert.equal(periodLabel({ days: 7 }), "أسبوع (7 أيام)");
  assert.equal(periodLabel({ days: 30 }), "شهر (30 يومًا)");
});
