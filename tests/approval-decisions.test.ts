import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * قرار الأسرة الجديدة (طلب المالك 2026-12-31): مكتملة ويُصرَّح لها، أو مع مهلة، أو محجوبة حتى تكمل.
 * لكل قرار حالته في القاعدة، ورسالة للأسرة توضح الإجراء (المهلة بتاريخها، والنواقص في الحجب).
 */
test(
  "the three decisions for a new family set its state and tell the family what was done",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const { reviewProducer } = await import("../src/server/management");
    const { setPushTransport, subscribePush } =
      await import("../src/server/push");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const sent: { endpoint: string; title: string; body: string }[] = [];
    setPushTransport(async (sub, payload) => {
      const p = JSON.parse(payload);
      sent.push({ endpoint: sub.endpoint, title: p.title, body: p.body });
    });
    const users: string[] = [];
    const families: string[] = [];
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    const admin = {
      id: randomUUID(),
      name: "مدير",
      phone: phone(),
      role: "admin" as const,
    };
    const family = async (name: string) => {
      const u = {
        id: randomUUID(),
        name,
        phone: phone(),
        role: "producer" as const,
      };
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [u.id, u.phone, u.name, u.role],
      );
      users.push(u.id);
      const id = randomUUID();
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'pending')",
        [id, u.id, "dec-" + id, name, city, u.phone],
      );
      families.push(id);
      await subscribePush(u as never, {
        endpoint: `https://push.invalid/decision-${u.id}`,
        keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) },
      });
      return { id, endpoint: `https://push.invalid/decision-${u.id}` };
    };
    const reached = async (endpoint: string) => {
      for (let i = 0; i < 100; i++) {
        const m = sent.find((x) => x.endpoint === endpoint);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 20));
      }
      return null;
    };
    const row = async (id: string) =>
      (
        await pool.query(
          `SELECT status,docs_status,docs_due_at,
             (docs_due_at - now()) BETWEEN interval '14 days' AND interval '16 days' AS fifteen
           FROM jdatna.producer_profiles WHERE id=$1`,
          [id],
        )
      ).rows[0];
    try {
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
        [admin.id, admin.phone, admin.name, admin.role],
      );
      users.push(admin.id);
      // 1) مكتملة ويُصرَّح لها: معتمدة مكتملة الشروط بلا مهلة، ورسالة الموافقة.
      const a = await family("أسرة مكتملة");
      await reviewProducer(admin as never, a.id, {
        decision: "complete",
        eligibilityConfirmed: true,
      });
      assert.deepEqual(
        { ...(await row(a.id)), fifteen: undefined, docs_due_at: undefined },
        {
          status: "approved",
          docs_status: "complete",
          docs_due_at: undefined,
          fifteen: undefined,
        },
      );
      assert.equal((await row(a.id)).docs_due_at, null);
      const ma = await reached(a.endpoint);
      assert.equal(ma?.title, "تمت الموافقة على أسرتك");
      assert.match(ma?.body ?? "", /اكتملت مستنداتك/);
      // 2) مع مهلة: معتمدة، ومهلة 15 يومًا، والرسالة فيها التاريخ؛ والرد يعيد التاريخ للإدارة.
      const b = await family("أسرة بمهلة");
      const rb = await reviewProducer(admin as never, b.id, {
        decision: "grace",
        eligibilityConfirmed: true,
      });
      const sb = await row(b.id);
      assert.equal(sb.status, "approved");
      assert.equal(sb.docs_status, null);
      assert.equal(sb.fifteen, true);
      assert.ok(rb.docsDueAt);
      const mb = await reached(b.endpoint);
      assert.equal(mb?.title, "تمت الموافقة على أسرتك مع مهلة للمستندات");
      assert.match(mb?.body ?? "", /قبل \S/);
      assert.doesNotMatch(mb?.body ?? "", /\{date\}/);
      // بلا تأكيد الأهلية: مرفوض.
      const c0 = await family("أسرة بلا تأكيد");
      await assert.rejects(
        reviewProducer(admin as never, c0.id, { decision: "grace" }),
      );
      // 3) محجوبة حتى تكمل: لا تظهر، والنواقص مطلوبة وتصل في الرسالة.
      const c = await family("أسرة محجوبة");
      await assert.rejects(
        reviewProducer(admin as never, c.id, { decision: "rejected" }),
      );
      await reviewProducer(admin as never, c.id, {
        decision: "rejected",
        reason: "شهادة الأسرة المنتجة",
      });
      assert.equal((await row(c.id)).status, "rejected");
      const mc = await reached(c.endpoint);
      assert.equal(mc?.title, "أسرتك بانتظار استكمال المستندات");
      assert.match(mc?.body ?? "", /شهادة الأسرة المنتجة/);
      assert.match(mc?.body ?? "", /محجوبة عن العملاء/);
      // التعديل لأسرة معتمدة بالخيارات الثلاثة نفسها (طلب المالك 2026-12-31):
      // «مكتملة» صارت ناقصة: «مع مهلة» تبدأ مهلة 15 يومًا وتُزال علامة الاكتمال.
      const ra = await reviewProducer(admin as never, a.id, {
        decision: "grace",
        eligibilityConfirmed: true,
      });
      const sa = await row(a.id);
      assert.equal(sa.status, "approved");
      assert.equal(sa.docs_status, null);
      assert.equal(sa.fifteen, true);
      assert.ok(ra.docsDueAt);
      // ومهلة قائمة لا تتكرر.
      await assert.rejects(
        reviewProducer(admin as never, a.id, {
          decision: "grace",
          eligibilityConfirmed: true,
        }),
        { status: 409 },
      );
      // ثم أكملت: «مكتملة» تزيل المهلة.
      await reviewProducer(admin as never, a.id, {
        decision: "complete",
        eligibilityConfirmed: true,
      });
      assert.equal((await row(a.id)).docs_due_at, null);
      // والمعتمدة تُحجب حتى تكمل.
      await reviewProducer(admin as never, b.id, {
        decision: "rejected",
        reason: "صورة الهوية الوطنية",
      });
      assert.equal((await row(b.id)).status, "rejected");
      // لا مباركة عامة مكررة مع رسالة القرار.
      assert.equal(
        sent.filter((x) => x.title === "مبارك اعتماد أسرتك").length,
        0,
      );
    } finally {
      setPushTransport(null as never);
      await pool.query(
        "DELETE FROM jdatna.admin_inbox WHERE party_id=ANY($1::uuid[])",
        [users],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_verifications WHERE producer_id=ANY($1::uuid[])",
        [families],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_profiles WHERE id=ANY($1::uuid[])",
        [families],
      );
      await pool.query(
        "DELETE FROM jdatna.push_subscriptions WHERE user_id=ANY($1::uuid[])",
        [users],
      );
      await pool
        .query(
          "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
          [users],
        )
        .catch(() => {});
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=$1",
        [admin.id],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users,
      ]);
    }
  },
);
