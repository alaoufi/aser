import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * «رسائل المستخدمين» (المرحلة 2، 2026-12-02): العضو يكتب للإدارة ويرى موضوعاته وحده، والإدارة بصلاحيتها
 * ترد فيُشعر العضو ويظهر الرد غير مقروء، والإغلاق، ورد العضو يعيدها مفتوحة.
 */
test(
  "members write to the administration and follow its replies in one thread",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const s = await import("../src/server/support");
    const push = await import("../src/server/push");
    push.setPushTransport(async () => {});
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ids: string[] = [];
    const user = async (role: string, permissions: string[] = []) => {
      const id = randomUUID();
      ids.push(id);
      const phone =
        "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
      await pool.query(
        "INSERT INTO jdatna.users(id,phone,name,role,phone_verified_at,permissions) VALUES($1,$2,'عضو الدعم',$3,now(),$4)",
        [id, phone, role, permissions],
      );
      return { id, name: "عضو الدعم", phone, role, permissions } as never;
    };
    try {
      const member = await user("customer");
      const other = await user("customer");
      const staff = await user("customer", ["support"]);
      const outsider = await user("customer", ["dialect"]);
      await assert.rejects(
        s.createTicket(member, { topic: "nope", subject: "x", body: "y" }),
      );
      const t = await s.createTicket(member, {
        topic: "complaint",
        subject: "تأخر الرد",
        body: "الأسرة لم ترد على طلبي",
      });
      assert.equal(t.status, "open");
      assert.equal(t.messages.length, 1);
      // يصل مسؤول الرسائل إشعار.
      const notes = async (u: { id: string }) =>
        Number(
          (
            await pool.query(
              "SELECT count(*) AS n FROM jdatna.notifications WHERE user_id=$1 AND url LIKE $2",
              [u.id, `%${t.id}%`],
            )
          ).rows[0].n,
        );
      assert.equal(await notes(staff as { id: string }), 1);
      // العضو الآخر لا يرى موضوعه، وصاحب صلاحية أخرى لا يرى القسم.
      await assert.rejects(s.ticketForMember(other, t.id), { status: 404 });
      await assert.rejects(s.adminTickets(outsider, {}), { status: 403 });
      const list = await s.adminTickets(staff, { status: "open" });
      const row = list.rows.find((r: { id: string }) => r.id === t.id);
      assert.equal(row.unread, 1);
      assert.equal(row.lastBody, "الأسرة لم ترد على طلبي");
      // الإدارة ترد: «تم الرد»، والعضو يُشعَر ويرى ردًا غير مقروء.
      const answered = await s.adminAnswer(staff, t.id, {
        body: "تواصلنا مع الأسرة، وسترد اليوم",
      });
      assert.equal(answered.status, "answered");
      assert.equal(await notes(member as { id: string }), 1);
      assert.equal(await s.myUnreadSupport(member), 1);
      const seen = await s.ticketForMember(member, t.id);
      assert.equal(seen.messages.length, 2);
      assert.equal(seen.messages[1].fromAdmin, true);
      assert.equal(await s.myUnreadSupport(member), 0);
      // العضو لا يرى جوال أي طرف في محادثته.
      assert.ok(!("userPhone" in seen));
      // الإغلاق، ثم رد العضو يعيدها مفتوحة.
      assert.equal(
        (await s.adminAnswer(staff, t.id, { status: "closed" })).status,
        "closed",
      );
      assert.equal(
        (await s.replyAsMember(member, t.id, { body: "ما زلت أنتظر" })).status,
        "open",
      );
      const logged = (
        await pool.query(
          "SELECT count(*) AS n FROM jdatna.admin_audit_logs WHERE actor_id=$1 AND action='support.answer'",
          [(staff as { id: string }).id],
        )
      ).rows[0].n;
      assert.equal(Number(logged), 2);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.support_tickets WHERE user_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
      push.setPushTransport(null);
    }
  },
);
