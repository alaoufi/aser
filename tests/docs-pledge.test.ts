import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  manageProduct,
  notifyLateDocuments,
  producerDocsAction,
  reviewProducer,
  saveProfile,
} from "../src/server/management";
import { setPushTransport, subscribePush } from "../src/server/push";
import { db } from "../src/server/db";

/**
 * قرار المالك 2026-11-28: لا تُقبل أسرة سجّلت إلا بعد موافقة الإدارة؛ التعهد بالمستندات يُسجَّل فقط،
 * ومهلة الـ15 يومًا تبدأ من موافقة الإدارة. المستند الجديد لا يُخفي المعتمدة. بعد المدة بلا مستند: تنبيه.
 */
test(
  "a pledge waits for the admin; approval starts 15 days for the documents; late ones alert the admin only",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const mk = async (role: "customer" | "admin") => {
      const u = { id: randomUUID(), name: role, phone: phone(), role };
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [u.id, u.phone, u.name, u.role],
      );
      return u;
    };
    const users: string[] = [];
    const producers: string[] = [];
    const sent: { endpoint: string; title: string; body: string }[] = [];
    setPushTransport(async (sub, payload) => {
      const p = JSON.parse(payload);
      sent.push({ endpoint: sub.endpoint, title: p.title, body: p.body });
    });
    const reached = async (title: string, name: string) => {
      for (let i = 0; i < 50; i++) {
        if (sent.some((x) => x.title === title && x.body.includes(name)))
          return true;
        await new Promise((r) => setTimeout(r, 20));
      }
      return false;
    };
    try {
      const admin = await mk("admin");
      users.push(admin.id);
      await subscribePush(admin, {
        endpoint: `https://push.invalid/pledge-admin-${admin.id}`,
        keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) },
      });
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      const category = (
        await pool.query("SELECT id FROM jdatna.categories LIMIT 1")
      ).rows[0].id;
      const form = (u: { phone: string }, tradeName: string) => ({
        nationalId: "1234567890",
        workLocation: "عنوان اختبار التعهد الخاص",
        name: "أسرة التعهد",
        tradeName,
        cityId: city,
        phone: u.phone,
        pickup: true,
        categoryIds: [category],
        documentType: "producer_certificate",
        documentId: null,
      });
      const tag = randomUUID().slice(0, 6);

      // 1) التعهد: تنتظر موافقة الإدارة (لا تظهر للعملاء)، ويُسجَّل التعهد بلا موعد بعد، وتنبيه للإدارة.
      const pledged = await mk("customer");
      users.push(pledged.id);
      const name1 = `شاهي التعهد ${tag}`;
      const p1 = await saveProfile(pledged, {
        ...form(pledged, name1),
        pledge: true,
      });
      producers.push(p1.id);
      assert.equal(p1.status, "pending");
      const row = (
        await pool.query(
          "SELECT status,docs_pledged_at,docs_due_at FROM jdatna.producer_profiles WHERE id=$1",
          [p1.id],
        )
      ).rows[0];
      assert.equal(row.status, "pending");
      assert.ok(row.docs_pledged_at);
      assert.equal(row.docs_due_at, null, "المهلة تبدأ من الموافقة");
      assert.equal(
        (
          await pool.query(
            "SELECT decision FROM jdatna.producer_verifications WHERE producer_id=$1 ORDER BY created_at DESC LIMIT 1",
            [p1.id],
          )
        ).rows[0].decision,
        "pending",
      );
      assert.ok(await reached("أسرة تنتظر الاعتماد", name1));
      // موافقة الإدارة («تفعيل» بلا مستند): مهلة 15 يومًا من الموافقة.
      await reviewProducer(admin as never, p1.id, {
        decision: "approved",
        eligibilityConfirmed: true,
      });
      const approved = (
        await pool.query(
          "SELECT status,EXTRACT(EPOCH FROM docs_due_at-now())/86400 AS days FROM jdatna.producer_profiles WHERE id=$1",
          [p1.id],
        )
      ).rows[0];
      assert.equal(approved.status, "approved");
      assert.equal(Math.round(Number(approved.days)), 15);
      // صار حساب أسرة.
      assert.equal(
        (
          await pool.query("SELECT role FROM jdatna.users WHERE id=$1", [
            pledged.id,
          ])
        ).rows[0].role,
        "producer",
      );

      // 2) بلا تعهد ولا مستند: ينتظر الاعتماد كما كان.
      const plain = await mk("customer");
      users.push(plain.id);
      const p2 = await saveProfile(plain, form(plain, `بلا تعهد ${tag}`));
      producers.push(p2.id);
      assert.equal(p2.status, "pending");

      // 3) المعتمدة بالتعهد ترفع مستندًا: تبقى ظاهرة، وتُنبَّه الإدارة لمراجعته.
      const doc = randomUUID();
      await pool.query(
        "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,'producer_certificate',$3,'application/pdf',1000)",
        [doc, pledged.id, `test/${doc}`],
      );
      const p1b = await saveProfile(pledged, {
        ...form(pledged, name1),
        documentId: doc,
        // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
        documentExpiresAt: "2030-01-01",
      });
      assert.equal(p1b.status, "approved", "المستند لا يُخفي الأسرة");
      assert.ok(await reached("مستند أسرة للمراجعة", name1));

      // 4) تغيير الاسم التجاري لأسرة اعتُمدت يعيدها للمراجعة، والتعهد لا يتجاوز ذلك.
      const renamed = await saveProfile(pledged, {
        ...form(pledged, `${name1} الجديد`),
        documentId: doc,
        // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
        documentExpiresAt: "2030-01-01",
        pledge: true,
      });
      assert.equal(renamed.status, "pending");

      // 5) مضت المدة بلا مستند: تنبيه الإدارة مرة واحدة، والأسرة تبقى معتمدة ظاهرة.
      const late = await mk("customer");
      users.push(late.id);
      await subscribePush(late, {
        endpoint: `https://push.invalid/pledge-family-${late.id}`,
        keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) },
      });
      const name3 = `متأخرة ${tag}`;
      const p3 = await saveProfile(late, {
        ...form(late, name3),
        pledge: true,
      });
      producers.push(p3.id);
      await reviewProducer(admin as never, p3.id, {
        decision: "approved",
        eligibilityConfirmed: true,
      });
      await pool.query(
        "UPDATE jdatna.producer_profiles SET docs_due_at=now()-interval '1 day' WHERE id=$1",
        [p3.id],
      );
      assert.ok((await notifyLateDocuments(500)) >= 1);
      assert.ok(await reached("أسرة تأخرت في المستندات", name3));
      const after = (
        await pool.query(
          "SELECT status,docs_late_notified_at FROM jdatna.producer_profiles WHERE id=$1",
          [p3.id],
        )
      ).rows[0];
      assert.equal(after.status, "approved");
      assert.ok(after.docs_late_notified_at);
      // الإشعارات تُرسل في الخلفية: يُنتظر وصول ما أُرسل قبل العدّ، حتى لا يُحسب متأخرٌ تكرارًا.
      await new Promise((r) => setTimeout(r, 500));
      const before = sent.filter((x) => x.body.includes(name3)).length;
      await notifyLateDocuments(500);
      await new Promise((r) => setTimeout(r, 500));
      assert.equal(
        sent.filter((x) => x.body.includes(name3)).length,
        before,
        "مرة واحدة فقط",
      );
      // والأسرة نفسها تُنبَّه (قرار المالك 2026-11-26).
      assert.ok(
        sent.some(
          (x) =>
            x.endpoint.includes(`pledge-family-${late.id}`) &&
            x.title === "انتهت مهلة المستندات",
        ),
      );

      // 6) قرار الإدارة: إخفاء المنتجات حتى رفع المستندات، ثم تمديد، ثم رفع المستند.
      const visibleProduct = randomUUID(),
        familyHidden = randomUUID();
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible,hidden_by)
         VALUES($1,$3,'شاهي','fixture','إبريق','available',true,NULL),($2,$3,'قهوة','fixture','دلة','available',false,'family')`,
        [visibleProduct, familyHidden, p3.id],
      );
      const state = async () =>
        (
          await pool.query(
            "SELECT id,visible,hidden_by FROM jdatna.products WHERE producer_id=$1 ORDER BY name",
            [p3.id],
          )
        ).rows.map(
          (r) =>
            `${r.id === visibleProduct ? "v" : "f"}:${r.visible}:${r.hidden_by}`,
        );
      const original = await state();
      // غير المخوّل لا يقرر.
      await assert.rejects(
        producerDocsAction(late, p3.id, { action: "hide" }),
        {
          status: 403,
        },
      );
      const hid = await producerDocsAction(admin, p3.id, { action: "hide" });
      assert.equal(hid.hidden, 1, "الظاهر فقط يُخفى");
      assert.ok(hid.docsHiddenAt);
      assert.deepEqual(
        (await state()).sort(),
        ["f:false:family", "v:false:docs"].sort(),
      );
      assert.ok(await reached("أُخفيت منتجاتك حتى رفع المستندات", ""));
      // الأسرة لا تُظهر المنتج المخفي لتأخر المستندات بنفسها.
      await assert.rejects(
        manageProduct(late, { id: visibleProduct, action: "show" }),
        { status: 403 },
      );
      // التمديد بالأشهر (2026-12-20): المهلة المنتهية تُمدَّد من اليوم، والمنتجات تعود كما كانت.
      const ext = await producerDocsAction(admin, p3.id, {
        action: "extend",
        months: 1,
      });
      assert.equal(ext.docsHiddenAt, null);
      const days = Math.round(
        (new Date(ext.docsDueAt).getTime() - Date.now()) / 86400000,
      );
      assert.ok(days >= 28 && days <= 31, `شهر تقريبًا: ${days}`);
      // والمهلة القائمة يُضاف إليها ولا تُقصَّر: شهران فوقها.
      const ext2 = await producerDocsAction(admin, p3.id, {
        action: "extend",
        months: 2,
      });
      const added = Math.round(
        (new Date(ext2.docsDueAt).getTime() -
          new Date(ext.docsDueAt).getTime()) /
          86400000,
      );
      assert.ok(added >= 59 && added <= 62, `شهران فوق المهلة: ${added}`);
      assert.deepEqual((await state()).sort(), original.sort());
      assert.equal(
        (
          await pool.query(
            "SELECT docs_late_notified_at FROM jdatna.producer_profiles WHERE id=$1",
            [p3.id],
          )
        ).rows[0].docs_late_notified_at,
        null,
        "يُنبَّه من جديد إن انتهت المهلة الممددة",
      );
      await assert.rejects(
        producerDocsAction(admin, p3.id, { action: "extend", months: 6 }),
      );
      // إخفاء ثم رفع المستند: تعود المنتجات تلقائيًا.
      await producerDocsAction(admin, p3.id, { action: "hide" });
      const doc3 = randomUUID();
      await pool.query(
        "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,'producer_certificate',$3,'application/pdf',1000)",
        [doc3, late.id, `test/${doc3}`],
      );
      const back = await saveProfile(late, {
        ...form(late, name3),
        documentId: doc3,
        // «انتهاء الرخصة» إلزامي مع المستند (قرار المالك 2026-11-29).
        documentExpiresAt: "2030-01-01",
      });
      assert.equal(back.status, "approved");
      assert.deepEqual((await state()).sort(), original.sort());
      assert.equal(
        (
          await pool.query(
            "SELECT docs_hidden_at FROM jdatna.producer_profiles WHERE id=$1",
            [p3.id],
          )
        ).rows[0].docs_hidden_at,
        null,
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE target_id=ANY($1::uuid[])",
        [producers],
      );
      await pool.query(
        "DELETE FROM jdatna.products WHERE producer_id=ANY($1::uuid[])",
        [producers],
      );
      setPushTransport(null);
      await pool.query(
        "DELETE FROM jdatna.push_subscriptions WHERE user_id=ANY($1::uuid[])",
        [users],
      );
      for (const table of [
        "producer_verifications",
        "producer_categories",
        "producer_private",
      ])
        await pool.query(
          `DELETE FROM jdatna.${table} WHERE producer_id=ANY($1::uuid[])`,
          [producers],
        );
      await pool.query(
        "DELETE FROM jdatna.producer_profiles WHERE id=ANY($1::uuid[])",
        [producers],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_documents WHERE user_id=ANY($1::uuid[])",
        [users],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users,
      ]);
      await pool.end();
    }
  },
);
