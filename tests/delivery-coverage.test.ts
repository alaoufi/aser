import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/server/db";
import { submitOrder } from "../src/server/orders";
import {
  coverageVerdict,
  deliveryCoverage,
  shortCoverageLabel,
} from "../src/server/delivery-coverage";
import type { LatLng } from "../src/lib/geo";
import type { SessionUser } from "../src/lib/types";

const square: LatLng[] = [
  [24.6, 46.6],
  [24.6, 46.8],
  [24.8, 46.8],
  [24.8, 46.6],
];
const inside = "https://maps.google.com/?q=24.700000,46.700000";
const outside = "https://maps.google.com/?q=21.500000,39.200000";

test("coverage verdict: list area, map zone, «not listed», and no coverage", () => {
  const list = { areaIds: ["city:a"], zones: [] };
  const map = { areaIds: [], zones: [square] };
  const both = { areaIds: ["city:a"], zones: [square] };
  assert.equal(
    coverageVerdict({ areaIds: [], zones: [] }, undefined, "حي النخيل"),
    "ok",
  );
  assert.equal(coverageVerdict(list, "city:a", "حي النخيل"), "ok");
  assert.equal(coverageVerdict(list, "other", "حي النخيل"), "outside");
  assert.equal(coverageVerdict(list, undefined, "حي النخيل"), "chooseArea");
  assert.equal(coverageVerdict(list, "city:stale", "حي النخيل"), "chooseArea");
  assert.equal(coverageVerdict(map, undefined, inside), "ok");
  assert.equal(coverageVerdict(map, undefined, outside), "outside");
  // عنوان مكتوب بلا إحداثيات: تتحقق منه الأسرة.
  assert.equal(coverageVerdict(map, undefined, "حي النخيل"), "ok");
  // الدبوس داخل منطقة الخريطة يكفي ولو لم تُذكر المنطقة في القائمة.
  assert.equal(coverageVerdict(both, "other", inside), "ok");
  assert.equal(coverageVerdict(both, "other", outside), "outside");
});

test("short coverage labels keep the last two levels", () => {
  assert.equal(shortCoverageLabel("منطقة الرياض"), "منطقة الرياض");
  assert.equal(
    shortCoverageLabel("منطقة الرياض / محافظة الخرج / الخرج / حي السيح"),
    "الخرج / حي السيح",
  );
  assert.equal(
    shortCoverageLabel(
      "منطقة الرياض / مدن القائمة السابقة (غير مصنفة لمحافظة) / الرياض",
    ),
    "منطقة الرياض / الرياض",
  );
});

test(
  "delivery orders outside the family's coverage are refused with the apology",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const mk = (name: string): SessionUser => ({
      id: randomUUID(),
      name,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: "customer",
    });
    const buyer = mk("عميل التغطية"),
      seller = mk("أسرة التغطية");
    const family = randomUUID(),
      product = randomUUID(),
      shipped = randomUUID();
    try {
      const city = (
        await pool.query(
          "SELECT c.id,c.name FROM jdatna.cities c JOIN jdatna.coverage_nodes n ON n.city_id=c.id LIMIT 1",
        )
      ).rows[0];
      for (const u of [buyer, seller])
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
          [u.id, u.name, u.phone, u === seller ? "producer" : "customer"],
        );
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,delivery,pickup) VALUES($1,$2,$3,'أسرة التغطية',$4,$5,'approved',true,false)",
        [family, seller.id, "cov-" + family.slice(0, 8), city.id, seller.phone],
      );
      await pool.query(
        "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$3,'مرقوق','وصف',20,'طبق','available'),($2,$3,'كليجا','وصف',20,'علبة','available')",
        [product, shipped, family],
      );
      await pool.query(
        "UPDATE jdatna.products SET delivery_scope='kingdom' WHERE id=$1",
        [shipped],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_coverage(producer_id,node_id) VALUES($1,$2)",
        [family, "city:" + city.id],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_zones(id,producer_id,position,name,fee,points) VALUES($1,$2,0,'شمال المدينة',NULL,$3)",
        [randomUUID(), family, JSON.stringify(square)],
      );
      const coverage = await deliveryCoverage(family);
      assert.deepEqual(
        coverage.areas.map((a) => a.id),
        ["city:" + city.id],
      );
      assert.ok(coverage.areas[0].label.endsWith(city.name));
      assert.equal(coverage.zones[0].name, "شمال المدينة");

      const day = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
      const order = (extra: Record<string, unknown>, productId = product) => ({
        productId,
        requestKey: randomUUID(),
        name: buyer.name,
        quantity: 1,
        meal: "lunch",
        startDate: day,
        days: 1,
        notes: "",
        fulfillment: "delivery",
        deliveryLocation: "حي النخيل، شارع 5",
        ...extra,
      });
      // منطقة غير مذكورة: اعتذار يذكر المنتج والأسرة.
      await assert.rejects(
        submitOrder(buyer, order({ deliveryArea: "other" })),
        (e: Error & { status?: number }) =>
          e.status === 400 &&
          e.message.includes("«مرقوق»") &&
          e.message.includes("أسرة التغطية") &&
          e.message.includes("لا يوجد توصيل لمنطقتك"),
      );
      // بلا اختيار منطقة.
      await assert.rejects(submitOrder(buyer, order({})), { status: 400 });
      // دبوس خارج مناطق الخريطة مع «غير موجودة».
      await assert.rejects(
        submitOrder(
          buyer,
          order({ deliveryArea: "other", deliveryLocation: outside }),
        ),
        { status: 400 },
      );
      // ضمن القائمة: يكتمل الطلب وتُحفظ المنطقة معه.
      const ok = await submitOrder(
        buyer,
        order({ deliveryArea: "city:" + city.id }),
      );
      assert.equal(ok.status, "pending");
      const snap = (
        await pool.query(
          "SELECT snapshot FROM jdatna.order_requests WHERE id=$1",
          [ok.id],
        )
      ).rows[0].snapshot;
      assert.ok(String(snap.deliveryArea).endsWith(city.name));
      // داخل منطقة الخريطة يكفي.
      assert.equal(
        (
          await submitOrder(
            buyer,
            order({ deliveryArea: "other", deliveryLocation: inside }),
          )
        ).status,
        "pending",
      );
      // الشحن لكل المملكة لا يُفحص بالمناطق.
      assert.equal(
        (await submitOrder(buyer, order({}, shipped))).status,
        "pending",
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.order_requests WHERE producer_id=$1",
        [family],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_zones WHERE producer_id=$1",
        [family],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_coverage WHERE producer_id=$1",
        [family],
      );
      await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        [buyer.id, seller.id],
      ]);
    }
  },
);
