import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * قرار المالك 2026-11-26: أرقام الحركة أرقام فقط. «عملية» = طلب مقبول أو مكتمل؛
 * لا يُحسب المنتظر ولا المرفوض ولا الملغى ولا طلب حساب مراجعة المتجر.
 */
test(
  "order counts on family and product cards count accepted and completed orders only",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { getProducer, getProduct } = await import("../src/server/catalog");
    const { activityTotals, resetActivityCache, countedOrderSql } =
      await import("../src/server/activity");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const owner = randomUUID();
    const buyer = randomUUID();
    const family = randomUUID();
    const product = randomUUID();
    const idle = randomUUID();
    const slug = "activity-" + family;
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة','" +
          phone() +
          "','producer',now()),($2,'عميل','" +
          phone() +
          "','customer',now())",
        [owner, buyer],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الأرقام',$4,$5,'approved')",
        [family, owner, slug, city, phone()],
      );
      await pool.query(
        "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible) VALUES($1,$3,'كليجا','وصف','meal','available',true),($2,$3,'بلا طلبات','وصف','meal','available',true)",
        [product, idle, family],
      );
      resetActivityCache();
      const before = await activityTotals();
      for (const [status, hash] of [
        ["accepted", "h"],
        ["completed", "h"],
        ["completed", "h"],
        ["pending", "h"],
        ["declined", "h"],
        ["cancelled", "h"],
        ["completed", "store-review"],
      ])
        await pool.query(
          "INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,meal,start_date,end_date,status) VALUES($1,$2,$3,$4,$5,$6,'{}','عميل','+966500000000',1,'lunch',current_date,current_date,$7)",
          [randomUUID(), randomUUID(), hash, buyer, family, product, status],
        );
      assert.equal((await getProducer(slug))?.orderCount, 3);
      assert.equal((await getProduct(product))?.orderCount, 3);
      assert.equal((await getProduct(idle))?.orderCount, 0);
      // أسرة مراجعة المتجر: طلب مقبول طلبه المراجع من الموقع لا يُحتسب (طلب المالك 2026-12-18).
      await pool.query(
        "UPDATE jdatna.producer_profiles SET review_only=true WHERE id=$1",
        [family],
      );
      assert.equal(
        (
          await pool.query(
            `SELECT count(*)::int AS n FROM jdatna.order_requests o WHERE o.producer_id=$1 AND ${countedOrderSql()}`,
            [family],
          )
        ).rows[0].n,
        0,
      );
      await pool.query(
        "UPDATE jdatna.producer_profiles SET review_only=false WHERE id=$1",
        [family],
      );
      resetActivityCache();
      const after = await activityTotals();
      // اختبارات أخرى تعمل معًا، فالمجموع لا يقل عن أثر هذه الطلبات.
      assert.ok(after.orders >= before.orders + 3);
      assert.ok(after.families >= 1 && after.products >= 1);
      for (const key of ["orders", "families", "products"] as const)
        assert.equal(typeof after[key], "number");
    } finally {
      await pool.query(
        "DELETE FROM jdatna.order_requests WHERE producer_id=$1",
        [family],
      );
      await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        [owner, buyer],
      ]);
    }
  },
);

/**
 * ملاحظة المالك 2026-12-06 (9.18.4.9): «المنتجات المعروضة 20 في الموقع و21 في الإدارة». الرقمان صارا
 * من تعريف واحد: المنتج المعروض ظاهر وغير محذوف لأسرة معتمدة ليست حساب مراجعة (ولو «غير متوفر اليوم»).
 */
test(
  "isolated platform counts: the site footer and the admin dashboard use one definition of a listed family and product",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { activityTotals, resetActivityCache, platformCountsSql } =
      await import("../src/server/activity");
    const { adminSummary } = await import("../src/server/admin");
    const pool = db();
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const client = await pool.connect();
    // لقطة ثابتة: ما تكتبه الاختبارات الأخرى أثناءها لا يغيّر الفرق.
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    try {
      const counts = async () =>
        (await client.query(`SELECT ${platformCountsSql}`)).rows[0] as {
          families: number;
          products: number;
          orders: number;
        };
      const before = await counts();
      const city = (
        await client.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const fam = async (status: string, reviewOnly = false) => {
        const user = randomUUID(),
          id = randomUUID();
        await client.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة',$2,'producer',now())",
          [user, phone()],
        );
        await client.query(
          "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,review_only) VALUES($1,$2,$3,'أسرة التعريف',$4,$5,$6,$7)",
          [id, user, `def-${id}`, city, phone(), status, reviewOnly],
        );
        return id;
      };
      const product = (family: string, extra: string, values: unknown[] = []) =>
        client.query(
          `INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible${extra ? "," + extra.split("=")[0] : ""})
           VALUES($1,$2,'صنف','وصف','meal',$3,$4${extra ? ",$5" : ""})`,
          [randomUUID(), family, ...values],
        );
      const listed = await fam("approved");
      const review = await fam("approved", true);
      const pending = await fam("pending");
      await product(listed, "", ["available", true]); // يُعد
      await product(listed, "", ["unavailable", true]); // يُعد: معروض بعلامة «غير متوفر»
      await product(listed, "", ["available", false]); // مخفي
      await product(listed, "deleted_at=", ["available", true, new Date()]); // محذوف
      await product(review, "", ["available", true]); // حساب مراجعة
      await product(pending, "", ["available", true]); // أسرة غير معتمدة
      const after = await counts();
      assert.equal(after.families - before.families, 1);
      assert.equal(after.products - before.products, 2);
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
    // الصفحتان تستعملان التعريف نفسه: أرقامهما متطابقة (يُعاد حتى تستقر مع الاختبارات الأخرى).
    let same = false;
    for (let i = 0; i < 5 && !same; i++) {
      resetActivityCache();
      const [site, admin] = await Promise.all([
        activityTotals(),
        adminSummary({ id: randomUUID(), role: "admin" } as never),
      ]);
      same =
        site.families === admin.familiesApproved &&
        site.products === admin.productsLive &&
        site.orders === admin.ordersCompleted;
    }
    assert.ok(same, "إحصائيات الموقع ولوحة التحكم من مصدر واحد");
    await pool.end();
  },
);
