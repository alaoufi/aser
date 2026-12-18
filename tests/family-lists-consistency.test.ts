import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * صدق الفلاتر وتطابق القوائم (طلب المالك 2026-12-18: «فيه مسجلين كأسرة ولم يظهروا مع الأسر … تأكد من
 * مصداقية الفلاتر»): الأسرة المعتمدة تظهر باسمها الظاهر (التجاري) في كل القوائم: قائمة الأسر، والرئيسية
 * بالمنطقة والمدينة والقسم، وقائمة «طبخات اليوم»، والبحث؛ وفي المراسلة بالاسم نفسه ومعه الاسم الداخلي.
 * والأسرة غير المعتمدة لا تظهر في أي منها. والاسم الداخلي خاص: لا يجده بحث الزوار.
 */
test(
  "an approved family shows by its public name in every list and filter, and a pending one in none",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const catalog = await import("../src/server/catalog");
    const { findRecipients } = await import("../src/server/admin-messages");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const tag = randomUUID().slice(0, 6);
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const [boss, owner, waiting] = [randomUUID(), randomUUID(), randomUUID()];
    const [family, pending, product] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const publicName = `مطبخ الهيل ${tag}`;
    const internal = `حصة الداخلية ${tag}`;
    const slug = `fl-${tag}`;
    const manager = {
      id: boss,
      name: "مدير",
      role: "admin",
      permissions: [],
    } as unknown as SessionUser;
    // الحساب «مدير» في الذاكرة فقط؛ في القاعدة عضو عادي، حتى لا يغيّر عدد المدراء لاختبار «آخر مدير» المتزامن.
    try {
      await pool.query(
        `INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES
         ($1,'مدير',$4,'customer',now()),($2,'عضو جديد',$5,'producer',now()),($3,'عضو جديد',$6,'producer',now())`,
        [boss, owner, waiting, ph(), ph(), ph()],
      );
      const place = (
        await pool.query(
          `SELECT c.id AS city,c.region_id AS region FROM jdatna.cities c
            WHERE c.id !~ '^[0-9a-f]{8}-' LIMIT 1`,
        )
      ).rows[0] as { city: string; region: string };
      const category = (
        await pool.query("SELECT id FROM jdatna.categories LIMIT 1")
      ).rows[0].id as string;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,trade_name,city_id,phone,status) VALUES
         ($1,$2,$3,$4,$5,$6,$7,'approved'),($8,$9,$10,$11,NULL,$6,$12,'pending')`,
        [
          family,
          owner,
          slug,
          internal,
          publicName,
          place.city,
          ph(),
          pending,
          waiting,
          `${slug}-p`,
          `أسرة تنتظر ${tag}`,
          ph(),
        ],
      );
      await pool.query(
        "INSERT INTO jdatna.producer_categories(producer_id,category_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [family, category],
      );
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status)
         VALUES($1,$2,$3,'و',20,'صحن','available')`,
        [product, family, `قهوة ${tag}`],
      );
      await pool.query(
        "INSERT INTO jdatna.product_categories(product_id,category_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [product, category],
      );

      const names = (rows: { slug?: string; name: string }[]) =>
        rows.filter((r) => r.slug?.startsWith(slug)).map((r) => r.name);

      // البحث بالاسم الظاهر يجدها، وبالاسم الداخلي لا (خاص بالأسرة والإدارة).
      assert.deepEqual(
        names(await catalog.searchProducers({ q: publicName })),
        [publicName],
      );
      assert.deepEqual(
        names(await catalog.searchProducers({ q: internal })),
        [],
      );
      // بحث الحروف المتشابهة (هـ/ة، ي/ى).
      assert.deepEqual(
        names(await catalog.searchProducers({ q: `مطبخ الهيل ${tag}` })),
        [publicName],
      );
      // الرئيسية: بلا فلتر، وبالمنطقة، وبالمدينة، وبالقسم.
      for (const f of [
        {},
        { region: place.region },
        { city: place.city },
        { category },
        { region: place.region, city: place.city, category },
      ]) {
        const r = await catalog.regionalProducers(f);
        assert.deepEqual(
          names([...r.local, ...r.nationwide]),
          [publicName],
          JSON.stringify(f),
        );
      }
      // قائمة الأسر في «طبخات اليوم».
      const lists = await catalog.browseLists({ region: place.region });
      assert.deepEqual(names(lists.families), [publicName]);
      // منتجها في نتائج البحث باسم الأسرة الظاهر.
      const products = await catalog.searchProducts({ q: `قهوة ${tag}` });
      assert.deepEqual(
        products.map((p) => p.producerName),
        [publicName],
      );

      // المراسلة: الاسم الظاهر ومعه الداخلي، والمنتظرة ليست «أسرة».
      const fam = await findRecipients(manager, {
        audience: "families",
        q: tag,
      });
      assert.deepEqual(
        fam.items.map((p) => [p.id, p.family]),
        [[owner, publicName]],
      );
      const members = await findRecipients(manager, {
        audience: "members",
        q: tag,
      });
      assert.ok(!members.items.some((p) => p.id === owner));
      // البحث في المراسلة بالاسم الداخلي يجدها، وتُعرض بالمعلن.
      assert.deepEqual(
        (
          await findRecipients(manager, { audience: "families", q: internal })
        ).items.map((p) => p.family),
        [publicName],
      );
      // والبحث بالاسم الظاهر يجدها أيضًا.
      assert.deepEqual(
        (
          await findRecipients(manager, { audience: "families", q: publicName })
        ).items.map((p) => p.id),
        [owner],
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.product_categories WHERE product_id=$1",
        [product],
      );
      await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
      await pool.query(
        "DELETE FROM jdatna.producer_categories WHERE producer_id=$1",
        [family],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_profiles WHERE id=ANY($1)",
        [[family, pending]],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
        [boss, owner, waiting],
      ]);
    }
  },
);
