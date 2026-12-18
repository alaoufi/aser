import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { knownName } from "../src/lib/member-name";

/**
 * عنوان إشعار الرسالة (ملاحظة المالك 2026-12-18: «رسالة جديدة من عضو جديد» غير صحيح): «رسالة جديدة من …»
 * باسم العضو إن كان معروفًا، وباسم الأسرة حين ترسل الأسرة، و«رسالة جديدة» فقط إن لم يُعرف الاسم.
 */
test("the placeholder name of a member who signed up without a name is not a known name", () => {
  assert.equal(knownName("عضو جديد"), "");
  assert.equal(knownName("  "), "");
  assert.equal(knownName(null), "");
  assert.equal(knownName(" نورة "), "نورة");
});

test(
  "chat notifications name a known member and the family, and drop the placeholder name",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const push = await import("../src/server/push");
    const { startConversation, sendMessage } =
      await import("../src/server/chat");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    push.setPushTransport(async () => {});
    const tag = randomUUID().slice(0, 8);
    const mk = (role: "customer" | "producer", name: string) =>
      ({
        id: randomUUID(),
        name,
        phone:
          "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
        role,
      }) as unknown as import("../src/lib/types").SessionUser;
    const unnamed = mk("customer", "عضو جديد");
    const named = mk("customer", "نورة");
    const owner = mk("producer", "صاحبة الأسرة");
    const familyId = randomUUID();
    const users = [unnamed, named, owner];
    const titles = async (userId: string) =>
      (
        await pool.query(
          "SELECT title FROM jdatna.notifications WHERE user_id=$1 ORDER BY created_at",
          [userId],
        )
      ).rows.map((r) => r.title as string);
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,$4,now())",
          [u.id, u.name, u.phone, u.role],
        );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'شعبيات الأولين',$4,$5,'approved')",
        [familyId, owner.id, `cn-${tag}`, city, owner.phone],
      );
      const a = await startConversation(unnamed, { producer: `cn-${tag}` });
      await sendMessage(unnamed, a.id, { body: "السلام عليكم" });
      // كل محادثة بوسمها، فلا يستبدل إشعارٌ الآخر.
      const b = await startConversation(named, { producer: `cn-${tag}` });
      await sendMessage(named, b.id, { body: "مرحبا" });
      await sendMessage(owner, a.id, { body: "أهلًا" });
      // الإشعار يُرسل دون انتظار؛ ننتظر حفظه.
      for (let i = 0; i < 50 && (await titles(unnamed.id)).length < 1; i++)
        await new Promise((r) => setTimeout(r, 50));
      for (let i = 0; i < 50 && (await titles(owner.id)).length < 2; i++)
        await new Promise((r) => setTimeout(r, 50));
      assert.deepEqual(await titles(owner.id), [
        "رسالة جديدة",
        "رسالة جديدة من نورة",
      ]);
      assert.deepEqual(await titles(unnamed.id), [
        "رسالة جديدة من شعبيات الأولين",
      ]);
    } finally {
      push.setPushTransport(null);
      const ids = users.map((u) => u.id);
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1)",
        [ids],
      );
      await pool.query(
        "DELETE FROM jdatna.messages WHERE conversation_id IN (SELECT id FROM jdatna.conversations WHERE producer_id=$1)",
        [familyId],
      );
      await pool.query(
        "DELETE FROM jdatna.conversations WHERE producer_id=$1",
        [familyId],
      );
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        familyId,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [ids]);
    }
  },
);
