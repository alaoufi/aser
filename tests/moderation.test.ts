import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_WORDS,
  scanMessage,
  normalizeText,
} from "../src/server/moderation";

const all = { phone: true, link: true, bank: true, abuse: true };
const scan = (s: string) => scanMessage(s, all, DEFAULT_WORDS);

test("scanMessage: يعلّم الأرقام والروابط والحسابات والألفاظ، ويترك الكلام العادي", () => {
  // الكلام العادي عن الطلب لا يُعلَّم، ولا الأرقام الصغيرة (كمية، سعر، وقت).
  for (const ok of [
    "السلام عليكم، أبغى صحنين كبسة الساعة 2",
    "السعر 45 ريال والتوصيل بعد العصر",
    "تمام جزاك الله خير، الطلب رقم 1234",
    "",
  ])
    assert.deepEqual(scan(ok), [], ok);
  // الجوال السعودي بكل كتاباته: أرقام عربية وفواصل ومفتاح الدولة، وذكر الواتساب.
  for (const phone of [
    "كلمني على 0551234567",
    "رقمي ٠٥٥١٢٣٤٥٦٧",
    "05 51 23 45 67",
    "+966 55 123 4567",
    "تواصل معي واتس",
    "wa.me/966551234567",
  ])
    assert.ok(scan(phone).includes("phone"), phone);
  for (const link of [
    "شوف https://example.com",
    "www.mystore.sa",
    "حسابي على t.me/somebody",
    "تابعني انستقرام insta: abc",
  ])
    assert.ok(scan(link).includes("link"), link);
  for (const bank of [
    "حول على SA0380000000608010167519",
    "ارسل لي الايبان",
    "تحويل بنكي أفضل",
    "ادفع stc pay",
  ])
    assert.ok(scan(bank).includes("bank"), bank);
  assert.ok(scan(`يا ${DEFAULT_WORDS[0]}`).includes("abuse"));
  // القاعدة المعطّلة لا تُعلِّم.
  assert.deepEqual(
    scanMessage("0551234567", { ...all, phone: false }, DEFAULT_WORDS),
    [],
  );
  // التوحيد: الأرقام العربية والتشكيل والتطويل والهمزات.
  assert.equal(normalizeText("أَهْلـــاً ٠٥"), "اهلا 05");
});

test(
  "isolated moderation: الإخفاء يُخرج التقييم من المتوسط ويُسجَّل، والرسالة المشبوهة تُعلَّم وتُراجَع بصلاحية القسم فقط",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const m = await import("../src/server/moderation");
    const { ratingSummary } = await import("../src/server/ratings");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const mk = (
      role: "customer" | "producer" | "admin" | "staff",
      name: string,
      permissions: string[] = [],
    ) => ({
      id: randomUUID(),
      name,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role,
      permissions,
    });
    const owner = mk("producer", "أسرة المراقبة"),
      buyer = mk("customer", "عميل المراقبة"),
      buyer2 = mk("customer", "عميل ثان"),
      admin = mk("admin", "مدير المراقبة"),
      moderator = mk("staff", "مشرف المراقبة", ["moderation"]),
      other = mk("staff", "مشرف آخر", ["support"]);
    const users = [owner, buyer, buyer2, admin, moderator, other];
    const familyId = randomUUID(),
      conv = randomUUID();
    m.forgetModerationSettings();
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
          [u.id, u.name, u.phone, u.role, u.permissions],
        );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
        [familyId, owner.id, "mod-" + familyId, owner.name, city, owner.phone],
      );
      // تقييمان: 5 و1 ← المتوسط 3. إخفاء الواحد يجعله 5 من تقييم واحد.
      const good = randomUUID(),
        bad = randomUUID();
      for (const [id, rater, stars, comment] of [
        [good, buyer, 5, "ممتاز"],
        [bad, buyer2, 1, "كلام مسيء"],
      ] as const)
        await pool.query(
          "INSERT INTO jdatna.ratings(id,kind,target_id,rater_id,rater_role,stars,comment) VALUES($1,'family',$2,$3,'member',$4,$5)",
          [id, familyId, rater.id, stars, comment],
        );
      assert.deepEqual(await ratingSummary("family", familyId), {
        average: 3,
        count: 2,
      });
      // صاحب صلاحية أخرى لا يدخل القسم، والإخفاء يحتاج سببًا.
      await assert.rejects(m.adminRatings(other, {}), { status: 403 });
      await assert.rejects(
        m.setRatingHidden(other, bad, { hidden: true, reason: "مسيء" }),
        {
          status: 403,
        },
      );
      await assert.rejects(
        m.setRatingHidden(moderator, bad, { hidden: true, reason: "" }),
      );
      const low = await m.adminRatings(moderator, {
        show: "low",
        q: "عميل ثان",
      });
      assert.deepEqual(
        low.rows.map((r) => r.id),
        [bad],
      );
      await m.setRatingHidden(moderator, bad, {
        hidden: true,
        reason: "تقييم مسيء",
      });
      assert.deepEqual(await ratingSummary("family", familyId), {
        average: 5,
        count: 1,
      });
      const hidden = await m.adminRatings(admin, {
        show: "hidden",
        q: "عميل ثان",
      });
      assert.equal(hidden.rows[0].hiddenReason, "تقييم مسيء");
      assert.equal(hidden.rows[0].hiddenBy, moderator.name);
      // الإرجاع يعيده للمتوسط، وكلا الإجراءين في سجل النشاطات.
      await m.setRatingHidden(admin, bad, { hidden: false, reason: "" });
      assert.equal((await ratingSummary("family", familyId)).count, 2);
      const audit = (
        await pool.query(
          "SELECT action FROM jdatna.admin_audit_logs WHERE target_id=$1 ORDER BY created_at",
          [bad],
        )
      ).rows.map((r) => r.action);
      assert.deepEqual(audit, ["rating.hide", "rating.show"]);

      // المحادثة: رسالة عادية لا تُعلَّم، ورسالة فيها رقم تُعلَّم مرة واحدة.
      await pool.query(
        "INSERT INTO jdatna.conversations(id,customer_id,producer_id) VALUES($1,$2,$3)",
        [conv, buyer.id, familyId],
      );
      const say = async (from: { id: string }, body: string) => {
        const id = randomUUID();
        await pool.query(
          "INSERT INTO jdatna.messages(id,conversation_id,sender_id,body) VALUES($1,$2,$3,$4)",
          [id, conv, from.id, body],
        );
        await m.flagMessage(id, conv, body);
        return id;
      };
      await say(buyer, "السلام عليكم");
      await say(owner, "هلا والله");
      const flagged = await say(buyer, "كلمني على 0551234567 أسهل");
      await m.flagMessage(flagged, conv, "كلمني على 0551234567 أسهل");
      await say(owner, "إن شاء الله");
      const flags = (
        await pool.query(
          "SELECT message_id,reasons FROM jdatna.message_flags WHERE conversation_id=$1",
          [conv],
        )
      ).rows;
      assert.deepEqual(flags, [{ message_id: flagged, reasons: ["phone"] }]);
      await assert.rejects(m.adminFlags(other, {}), { status: 403 });
      const open = await m.adminFlags(moderator, { status: "open" });
      const row = open.rows.find((r) => r.id === flagged);
      assert.ok(row);
      assert.equal(row.senderName, buyer.name);
      assert.equal(row.fromCustomer, true);
      // الفتح يُظهر ما حولها فقط ويُسجَّل.
      const around = await m.flagContext(moderator, flagged);
      assert.equal(around.messages.length, 4);
      assert.ok(around.messages.some((x) => x.id === flagged));
      await m.reviewFlag(moderator, flagged, {
        decision: "warned",
        note: "أول مرة",
      });
      assert.equal(
        (await m.adminFlags(moderator, { status: "open" })).rows.some(
          (r) => r.id === flagged,
        ),
        false,
      );
      const done = (
        await m.adminFlags(admin, { status: "reviewed" })
      ).rows.find((r) => r.id === flagged);
      assert.equal(done?.decision, "warned");
      // المرسل وصله تنبيه، والفتح والقرار في السجل.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1 AND url=$2",
            [buyer.id, `/messages?c=${conv}`],
          )
        ).rows[0].n,
        1,
      );
      assert.deepEqual(
        (
          await pool.query(
            "SELECT action FROM jdatna.admin_audit_logs WHERE target_id=$1 ORDER BY created_at",
            [flagged],
          )
        ).rows.map((r) => r.action),
        ["moderation.view", "moderation.review"],
      );
      // القواعد: إيقاف قاعدة الجوال يمنع تعليم الرسائل الجديدة.
      await m.saveModerationSettings(admin, {
        rules: { ...all, phone: false },
        words: DEFAULT_WORDS,
      });
      const after = await say(buyer, "0551234567");
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.message_flags WHERE message_id=$1",
            [after],
          )
        ).rows[0].n,
        0,
      );
    } finally {
      await pool.query(
        "DELETE FROM jdatna.site_settings WHERE key LIKE 'moderation.%'",
      );
      m.forgetModerationSettings();
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query(
        "DELETE FROM jdatna.message_flags WHERE conversation_id=$1",
        [conv],
      );
      await pool.query("DELETE FROM jdatna.messages WHERE conversation_id=$1", [
        conv,
      ]);
      await pool.query("DELETE FROM jdatna.conversations WHERE id=$1", [conv]);
      await pool.query(
        "DELETE FROM jdatna.ratings WHERE rater_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        familyId,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users.map((u) => u.id),
      ]);
      await pool.end();
    }
  },
);
