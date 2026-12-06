import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/** كل صفحات الصندوق (ملفات الاختبار تعمل معًا على القاعدة نفسها، فقد تزيد الصفوف على صفحة). */
async function allRows(
  inbox: typeof import("../src/server/admin-inbox"),
  user: unknown,
  input: Record<string, string>,
) {
  type Row = Awaited<ReturnType<typeof inbox.adminInbox>>["rows"][number];
  const rows: Row[] = [];
  for (;;) {
    const last = rows.at(-1);
    const page = await inbox.adminInbox(user as never, {
      ...input,
      ...(last
        ? {
            before: new Date(last.updatedAt).toISOString(),
            beforeOpen: String(!last.handledAt),
          }
        : {}),
    });
    rows.push(...page.rows);
    if (!page.more) return rows;
  }
}

test(
  "isolated admin inbox: كل إشعار إداري يُحفظ مرة بمصدره، وغير المعالَج أولًا، ومن اطّلع ومن عالج، وكل عضو يرى ما يخصه",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const inbox = await import("../src/server/admin-inbox");
    const { myNotifications, saveNotification } =
      await import("../src/server/notifications");
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const mk = (
      role: "customer" | "admin" | "staff",
      name: string,
      permissions: string[] = [],
    ) => ({
      id: randomUUID(),
      name,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role,
      permissions,
    });
    const admin = mk("admin", "مدير الصندوق"),
      support = mk("staff", "مشرف الرسائل", ["support"]),
      other = mk("staff", "مشرف المنتجات", ["products"]),
      member = mk("customer", "عضو عادي");
    const users = [admin, support, other, member];
    const tag = `support-${randomUUID()}`;
    // الصندوق مشترك، فنعزل صفوف الاختبار بعلامة في العنوان.
    const mark = randomUUID().slice(0, 8);
    const mine = <T extends { title: string }>(rows: T[]) =>
      rows.filter((r) => r.title.includes(mark));
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES($1,$2,$3,$4,now(),$5)",
          [u.id, u.name, u.phone, u.role, u.permissions],
        );
      await inbox.recordAdminAlert("suggestions", {
        title: `اقتراح ${mark}`,
        body: "أضيفوا قسم الحلويات",
        url: "/admin?tab=suggestions",
      });
      await inbox.recordAdminAlert("support", {
        title: `رسالة ${mark}`,
        body: "الأولى",
        url: "/admin/support?t=1",
        tag,
      });
      // رسالة ثانية في التذكرة نفسها قبل المعالجة: الصف نفسه يتحدّث ويُحسب التكرار.
      await inbox.recordAdminAlert("support", {
        title: `رسالة ${mark}`,
        body: "الثانية",
        url: "/admin/support?t=1",
        tag,
      });
      await inbox.recordAdminAlert("sms", {
        title: `توقف ${mark}`,
        body: "تعذر الإرسال",
        url: "/admin/settings",
        tag: `sms-${mark}`,
      });
      // روابط خارج الموقع لا تُحفظ.
      await inbox.recordAdminAlert("security", {
        title: `أمن ${mark}`,
        url: "https://evil.example",
      });
      const all = mine(await allRows(inbox, admin, {}));
      assert.equal(all.length, 4);
      const ticket = all.find((r) => r.source === "support");
      assert.ok(ticket);
      assert.equal(ticket.repeats, 2);
      assert.equal(ticket.body, "الثانية");
      assert.equal(all.find((r) => r.source === "security")?.url, "/admin");
      // مشرف الرسائل يرى رسائل المستخدمين وما هو لكل الإدارة فقط، والعضو العادي لا يدخل.
      assert.deepEqual(
        mine(await allRows(inbox, support, {}))
          .map((r) => r.source)
          .sort(),
        ["sms", "support"],
      );
      assert.deepEqual(
        mine(await allRows(inbox, other, {})).map((r) => r.source),
        ["sms"],
      );
      await assert.rejects(inbox.adminInbox(member, {}), { status: 403 });
      await assert.rejects(
        inbox.actOnInbox(other, ticket.id, { action: "seen" }),
        { status: 404 },
      );
      // الاطّلاع يسجّل أول من فتح، ولا يتغيّر بفتح عضو آخر.
      await inbox.actOnInbox(support, ticket.id, { action: "seen" });
      await inbox.actOnInbox(admin, ticket.id, { action: "seen" });
      let row = mine(await allRows(inbox, admin, {})).find(
        (r) => r.id === ticket.id,
      );
      assert.equal(row?.seenBy, support.name);
      assert.equal(row?.handledAt, null);
      // الرد من مكانه يعالجه تلقائيًا بمن ردّ، فينزل تحت غير المعالَج.
      await inbox.handleAdminAlert(tag, support, "ردّ على الرسالة");
      const ordered = mine(await allRows(inbox, admin, {}));
      assert.equal(ordered.at(-1)?.id, ticket.id);
      assert.ok(ordered.slice(0, -1).every((r) => !r.handledAt));
      row = ordered.at(-1);
      assert.equal(row?.handledBy, support.name);
      assert.equal(row?.handledNote, "ردّ على الرسالة");
      // رسالة جديدة في التذكرة بعد المعالجة: صف جديد غير معالَج.
      await inbox.recordAdminAlert("support", {
        title: `رسالة ${mark}`,
        body: "الثالثة",
        url: "/admin/support?t=1",
        tag,
      });
      assert.equal(
        mine(await allRows(inbox, admin, { status: "open" })).filter(
          (r) => r.source === "support",
        ).length,
        1,
      );
      // «تمت المعالجة» يدويًا مع ملاحظة، ثم «إعادة فتح»، وكلاهما في سجل النشاطات.
      const sms = all.find((r) => r.source === "sms");
      assert.ok(sms);
      await inbox.actOnInbox(other, sms.id, {
        action: "handled",
        note: "تواصلنا مع المزود",
      });
      row = mine(await allRows(inbox, admin, { status: "handled" })).find(
        (r) => r.id === sms.id,
      );
      assert.equal(row?.handledBy, other.name);
      assert.equal(row?.seenBy, other.name);
      await inbox.actOnInbox(admin, sms.id, { action: "reopen" });
      assert.ok(
        mine(await allRows(inbox, admin, { status: "open" })).some(
          (r) => r.id === sms.id,
        ),
      );
      assert.deepEqual(
        (
          await pool.query(
            "SELECT action FROM jdatna.admin_audit_logs WHERE target_id=$1 ORDER BY created_at",
            [sms.id],
          )
        ).rows.map((r) => r.action),
        ["inbox.handled", "inbox.reopen"],
      );
      // (ملفات اختبار أخرى تكتب في الصندوق معًا، فيُتحقق من الصف نفسه لا من العدد الكلي.)
      await inbox.actOnInbox(support, sms.id, { action: "handled" });
      assert.ok(
        !mine(await allRows(inbox, support, { status: "open" })).some(
          (r) => r.id === sms.id,
        ),
      );

      // جرس العضو: غير المقروء أولًا ولو كان أقدم.
      await saveNotification(member.id, {
        title: "قديم غير مقروء",
        body: "",
        url: "/",
      });
      await saveNotification(member.id, {
        title: "جديد مقروء",
        body: "",
        url: "/",
      });
      await pool.query(
        "UPDATE jdatna.notifications SET read_at=now(),created_at=now()+interval '1 minute' WHERE user_id=$1 AND title='جديد مقروء'",
        [member.id],
      );
      const bell = await myNotifications(member as never);
      assert.deepEqual(
        bell.items.map((n) => [n.title, n.read]),
        [
          ["قديم غير مقروء", false],
          ["جديد مقروء", true],
        ],
      );
      assert.equal(bell.unread, 1);
    } finally {
      await pool.query("DELETE FROM jdatna.admin_inbox WHERE title LIKE $1", [
        `%${mark}%`,
      ]);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users.map((u) => u.id),
      ]);
      await pool.end();
    }
  },
);
