import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/** «رقم المنتج» (طلب المالك 2026-12-08): رقم قصير فريد يُعطى تلقائيًا بالتسلسل، ويظهر مع المنتج. */
test(
  "each new product gets the next unique short number",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { getProduct } = await import("../src/server/catalog");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const user = randomUUID(),
      family = randomUUID(),
      a = randomUUID(),
      b = randomUUID();
    try {
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const phone =
        "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة الأرقام',$2,'producer',now())",
        [user, phone],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الأرقام',$4,$5,'approved')",
        [family, user, "no-" + family, city, phone],
      );
      for (const id of [a, b])
        await pool.query(
          "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق','وصف',10,'طبق','available')",
          [id, family],
        );
      const [pa, pb] = [await getProduct(a), await getProduct(b)];
      assert.ok(Number.isInteger(pa?.productNo) && pa!.productNo! > 0);
      assert.equal(pb?.productNo, pa!.productNo! + 1);
      // فريد: لا يُعطى رقم مستخدم.
      await assert.rejects(
        pool.query("UPDATE jdatna.products SET product_no=$2 WHERE id=$1", [
          b,
          pa!.productNo,
        ]),
        { code: "23505" },
      );
    } finally {
      await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user]);
    }
  },
);
