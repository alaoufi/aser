import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * خريطة الموقع تحمل صورة المنتج العامة (2026-12-18: الظهور في محركات البحث)، فتظهر في بحث الصور؛
 * ولا تحمل روابط API الأخرى التي يمنعها robots.
 */
test(
  "the sitemap carries public product images and skips private API paths",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { default: sitemap } = await import("../src/app/sitemap");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const [owner, family, product] = [randomUUID(), randomUUID(), randomUUID()];
    const media = randomUUID();
    const slug = "sm-" + family.slice(0, 8);
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة',$2,'producer',now())",
        [
          owner,
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        ],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,logo_url)
         VALUES($1,$2,$3,'أسرة الخريطة',$4,'+966500000000','approved','/api/producers/x/logo')`,
        [family, owner, slug, city],
      );
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status,image_url)
         VALUES($1,$2,'قرصان','و',30,'صحن','available',$3)`,
        [product, family, `/api/media/${media}`],
      );
      const map = await sitemap();
      const item = map.find((e) => e.url.endsWith(`/products/${product}`));
      assert.ok(item);
      assert.deepEqual(item.images, [`https://jdtna.sa/api/media/${media}`]);
      const home = map.find((e) => e.url.endsWith(`/producers/${slug}`));
      assert.ok(home);
      assert.equal(home.images, undefined);
    } finally {
      await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [owner]);
    }
  },
);
