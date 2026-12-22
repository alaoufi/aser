import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * مراسلة الأعضاء والأسر من الإدارة (طلب المالك 2026-12-18): للجميع أو لمحددين، والفئة أعضاء أو أسر أو
 * الاثنان؛ تصل إشعارًا يفتح صفحة الرسالة، ولا يراها غير مستلمها، ولا ترسلها إلا الصلاحية.
 */
test(
  "a manager with the messages permission sends to all families or to chosen members, and only recipients read it",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const m = await import("../src/server/admin-messages");
    const { setPushTransport } = await import("../src/server/push");
    const pushed: string[] = [];
    setPushTransport(async (_sub, data) => {
      pushed.push(data);
    });
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const tag = randomUUID().slice(0, 6);
    const [boss, plain, member, familyUser, reviewer, family] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const as = (id: string, role: string, permissions: string[] = []) =>
      ({ id, name: "x", role, permissions }) as unknown as SessionUser;
    const manager = as(boss, "customer", ["messages"]);
    const users = [boss, plain, member, familyUser, reviewer];
    let ids: string[] = [];
    const titles = async (userId: string) =>
      (
        await pool.query(
          "SELECT title,url FROM jdatna.notifications WHERE user_id=$1 AND tag LIKE 'admin-message-%' ORDER BY created_at",
          [userId],
        )
      ).rows as { title: string; url: string }[];
    try {
      await pool.query(
        `INSERT INTO jdatna.users(id,name,phone,role,permissions,phone_verified_at,review_account) VALUES
         ($1,'مشرف المراسلة',$6,'customer','{messages}',now(),false),
         ($2,'عضو بلا صلاحية',$7,'customer','{}',now(),false),
         ($3,$11,$8,'customer','{}',now(),false),
         ($4,'صاحبة الأسرة',$9,'producer','{}',now(),false),
         ($5,'مراجع المتجر',$10,'customer','{}',now(),true)`,
        [...users, ph(), ph(), ph(), ph(), ph(), "نورة " + tag],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status)
         VALUES($1,$2,$3,$4,$5,$6,'approved')`,
        [family, familyUser, "msg-" + tag, "أسرة " + tag, city, ph()],
      );

      // الصلاحية شرط للبحث والإرسال.
      await assert.rejects(
        m.findRecipients(as(plain, "customer"), { audience: "both" }),
        { status: 403 },
      );
      // البحث بالفئة: الأسرة في «الأسر» لا في «الأعضاء»، والمراجع لا يظهر.
      const fam = await m.findRecipients(manager, {
        audience: "families",
        q: tag,
      });
      assert.deepEqual(
        fam.items.map((p) => [p.id, p.kind, p.family]),
        [[familyUser, "family", "أسرة " + tag]],
      );
      const mem = await m.findRecipients(manager, {
        audience: "members",
        q: tag,
      });
      assert.deepEqual(
        mem.items.map((p) => p.id),
        [member],
      );

      // لكل الأسر: تصل الأسرة، لا العضو ولا المراجع ولا المرسل.
      const all = await m.sendAdminMessage(
        manager,
        {
          title: "تحديث للأسر",
          body: "نص الرسالة",
          link: "https://jdtna.sa/guide",
          audience: "families",
          target: "all",
        },
        null,
      );
      ids.push(all.id);
      const got = (
        await pool.query(
          "SELECT user_id FROM jdatna.admin_message_recipients WHERE message_id=$1",
          [all.id],
        )
      ).rows.map((r) => r.user_id);
      assert.ok(got.includes(familyUser));
      assert.ok(!got.includes(member) && !got.includes(reviewer));
      assert.ok(!got.includes(boss));

      const { subscribePush } = await import("../src/server/push");
      await subscribePush(as(member, "customer"), {
        endpoint: `https://push.invalid/admin-msg-${member}`,
        keys: { p256dh: "p".repeat(40), auth: "a".repeat(16) },
      });
      // لمحدد: العضو وحده، ولو أُرسل معه معرّف أسرة خارج الفئة.
      const one = await m.sendAdminMessage(
        manager,
        {
          title: "لك وحدك",
          body: "مرحبا",
          audience: "members",
          target: "selected",
          ids: [member, familyUser],
        },
        null,
      );
      ids.push(one.id);
      assert.equal(one.recipients, 1);
      for (let i = 0; i < 60 && (await titles(member)).length < 1; i++)
        await new Promise((r) => setTimeout(r, 50));
      // المتصفح: إشعار يبقى ظاهرًا حتى يُفتح، ومدة بقائه لا تُرسل في محتواه.
      for (let i = 0; i < 60 && !pushed.length; i++)
        await new Promise((r) => setTimeout(r, 50));
      const web = JSON.parse(pushed.at(-1) ?? "{}");
      assert.equal(web.title, "لك وحدك");
      assert.equal(web.sticky, true);
      assert.equal(web.ttl, undefined);
      assert.deepEqual(await titles(member), [
        { title: "لك وحدك", url: `/notifications/m/${one.id}` },
      ]);
      // تقرير الوصول في الإدارة: جهاز واحد مفعّل وقُبل الإرسال إليه.
      let report: { pushed?: number; noDevice?: number; failed?: number } = {};
      for (let i = 0; i < 60 && !report.pushed; i++) {
        report =
          (await m.adminMessages(manager)).find((x) => x.id === one.id) ?? {};
        if (!report.pushed) await new Promise((r) => setTimeout(r, 50));
      }
      assert.deepEqual(
        [report.pushed, report.noDevice, report.failed],
        [1, 0, 0],
      );

      // نافذة الموقع: أحدث غير المقروء للمستلم، ولا شيء لغيره.
      const pending = await m.unreadAdminMessage(as(member, "customer"));
      assert.equal(pending.message?.id, one.id);
      assert.equal(
        (await m.unreadAdminMessage(as(plain, "customer"))).message,
        null,
      );
      // يقرؤها مستلمها فتُعلَّم مقروءة؛ وغيره لا يراها.
      const read = await m.readAdminMessage(as(member, "customer"), one.id);
      assert.equal(read.title, "لك وحدك");
      assert.equal(read.image, null);
      await assert.rejects(
        m.readAdminMessage(as(familyUser, "producer"), one.id),
        { status: 404 },
      );
      // بعد القراءة لا تعود النافذة.
      assert.equal(
        (await m.unreadAdminMessage(as(member, "customer"))).message,
        null,
      );
      const sent = await m.adminMessages(manager);
      const row = sent.find((s) => s.id === one.id);
      assert.equal(row?.recipients, 1);
      assert.equal(row?.reads, 1);

      // التحقق: رابط غير https، واختيار بلا مستلم، وبلا صلاحية.
      await assert.rejects(
        m.sendAdminMessage(
          manager,
          {
            title: "ع",
            body: "ن",
            link: "http://x.y",
            audience: "both",
            target: "all",
          },
          null,
        ),
      );
      await assert.rejects(
        m.sendAdminMessage(
          manager,
          { title: "ع", body: "ن", audience: "both", target: "selected" },
          null,
        ),
        { status: 400 },
      );
      await assert.rejects(
        m.sendAdminMessage(
          as(plain, "customer"),
          { title: "ع", body: "ن", audience: "both", target: "all" },
          null,
        ),
        { status: 403 },
      );
    } finally {
      setPushTransport(null);
      await pool.query(
        "DELETE FROM jdatna.push_subscriptions WHERE user_id=ANY($1)",
        [users],
      );
      // رسالة «للجميع» وصلت لكل حسابات قاعدة الاختبار: تُحذف إشعاراتها كلها.
      await pool.query("DELETE FROM jdatna.notifications WHERE tag=ANY($1)", [
        ids.map((id) => `admin-message-${id}`),
      ]);
      await pool.query("DELETE FROM jdatna.admin_messages WHERE id=ANY($1)", [
        ids,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE target_id=ANY($1)",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [users]);
      ids = [];
    }
  },
);
