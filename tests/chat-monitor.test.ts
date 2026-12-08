import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "../src/server/db";
import type { SessionUser } from "../src/lib/types";
import {
  startConversation,
  sendMessage,
  sendVoice,
  sendImage,
  deleteConversation,
  adminVoice,
  adminImage,
} from "../src/server/chat";
import { adminChats, adminChatTranscript } from "../src/server/chat-monitor";

test(
  "all-chats monitor: only the chats permission sees every conversation, voice and image, and each look is logged",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const tag = randomUUID().slice(0, 8);
    const mk = (
      name: string,
      role: "customer" | "producer" = "customer",
      permissions: string[] = [],
    ): SessionUser & { permissions: string[] } => ({
      id: randomUUID(),
      name: `${name} ${tag}`,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role,
      permissions,
    });
    const customer = mk("عميل المراقبة"),
      family = mk("أسرة المراقبة", "producer"),
      monitor = mk("مراقب", "customer", ["chats"]),
      deletedOnly = mk("مراجع المحذوفة", "customer", ["deleted-chats"]),
      plain = mk("مدير آخر", "customer", ["orders"]);
    const users = [customer, family, monitor, deletedOnly, plain];
    const familyId = randomUUID();
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,permissions,phone_verified_at) VALUES($1,$2,$3,$4,$5,now())",
          [u.id, u.name, u.phone, u.role, u.permissions],
        );
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
        [
          familyId,
          family.id,
          "mon-" + tag,
          family.name,
          (await pool.query("SELECT id FROM jdatna.cities LIMIT 1")).rows[0].id,
          family.phone,
        ],
      );
      const { id } = await startConversation(customer, {
        producer: "mon-" + tag,
      });
      await sendMessage(customer, id, { body: "مرحبا" });
      const webm = new Uint8Array(400);
      webm.set([0x1a, 0x45, 0xdf, 0xa3]);
      webm.fill(7, 4);
      const voice = await sendVoice(family, id, webm, 2000);
      const photo = await sharp({
        create: { width: 40, height: 30, channels: 3, background: "#c84" },
      })
        .png()
        .toBuffer();
      const pic = await sendImage(customer, id, photo, "الطبق");

      for (const who of [customer, family, deletedOnly, plain]) {
        await assert.rejects(adminChats(who, ""), { status: 403 });
        await assert.rejects(adminChatTranscript(who, id), {
          status: 403,
        });
      }
      // المحادثة قائمة: «المحذوفة» لا تفتح صوتها ولا صورتها.
      await assert.rejects(adminVoice(deletedOnly, voice.id), {
        status: 404,
      });
      await assert.rejects(adminImage(deletedOnly, pic.id), {
        status: 404,
      });
      await assert.rejects(adminImage(plain, pic.id), { status: 403 });

      const found = (await adminChats(monitor, `مراقبة ${tag}`)).find(
        (c) => c.id === id,
      );
      assert.ok(found);
      assert.deepEqual(
        [found.messages, found.voices, found.images, found.deleted],
        [3, 1, 1, false],
      );
      assert.equal(found.otherName, family.name);
      assert.equal((await adminChats(monitor, "لا-يوجد-" + tag)).length, 0);
      // رموز البحث تُعامل حرفيًا.
      assert.equal(
        (await adminChats(monitor, "%")).some((c) => c.id === id),
        false,
      );

      const lines = await adminChatTranscript(monitor, id);
      assert.deepEqual(
        lines.map((m) => [m.body, m.customer, m.voiceMs != null, m.image]),
        [
          ["مرحبا", true, false, false],
          [voice.body, false, true, false],
          ["الطبق", true, false, true],
        ],
      );
      assert.equal((await adminVoice(monitor, voice.id)).mime, "audio/webm");
      assert.equal(
        (await sharp(await adminImage(monitor, pic.id)).metadata()).format,
        "webp",
      );
      await assert.rejects(adminChatTranscript(monitor, randomUUID()), {
        status: 404,
      });
      const logged = (
        await pool.query(
          "SELECT action,target_id FROM jdatna.admin_audit_logs WHERE actor_id=$1 ORDER BY created_at",
          [monitor.id],
        )
      ).rows.map((r) => `${r.action}:${r.target_id}`);
      assert.deepEqual(logged, [
        `chat.view:${id}`,
        `chat.media:${voice.id}`,
        `chat.media:${pic.id}`,
      ]);
      // بعد الحذف تبقى للمراقب كاملة، و«المحذوفة» تفتح وسائطها دون تسجيل.
      await deleteConversation(customer, id);
      assert.equal(
        (await adminChats(monitor, `مراقبة ${tag}`)).find((c) => c.id === id)
          ?.deleted,
        true,
      );
      assert.equal((await adminChatTranscript(monitor, id)).length, 3);
      assert.equal(
        (await adminVoice(deletedOnly, voice.id)).mime,
        "audio/webm",
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM jdatna.admin_audit_logs WHERE actor_id=$1",
            [deletedOnly.id],
          )
        ).rows[0].n,
        0,
      );
    } finally {
      const ids = users.map((u) => u.id);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query(
        "DELETE FROM jdatna.conversation_deletions WHERE conversation_id IN (SELECT id FROM jdatna.conversations WHERE producer_id=$1)",
        [familyId],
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
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
    }
  },
);
