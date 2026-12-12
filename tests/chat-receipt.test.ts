import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "../src/server/db";
import {
  startConversation,
  sendReceipt,
  receiptOf,
  adminReceipt,
  conversationMessages,
} from "../src/server/chat";
import { prepareReceipt, receiptFileName } from "../src/server/chat-receipt";

test("receipt files: images keep their resolution without hidden data, PDFs stay as they are, names are safe", async () => {
  const photo = await sharp({
    create: { width: 2400, height: 3200, channels: 3, background: "#ddd" },
  })
    .jpeg()
    .withExif({ IFD0: { Make: "SecretPhone" } })
    .toBuffer();
  const img = await prepareReceipt(photo, "سند التحويل.JPG");
  assert.equal(img.mime, "image/jpeg");
  assert.deepEqual([img.width, img.height], [2400, 3200]);
  assert.equal((await sharp(img.data).metadata()).exif, undefined);
  assert.equal(img.data.includes(Buffer.from("SecretPhone")), false);
  assert.equal(img.fileName, "سند التحويل.jpg");

  const pdf = Buffer.concat([
    Buffer.from("%PDF-1.4\n"),
    Buffer.alloc(300, 32),
    Buffer.from("\n%%EOF"),
  ]);
  const doc = await prepareReceipt(pdf, "../../etc/passwd.pdf");
  assert.equal(doc.mime, "application/pdf");
  assert.deepEqual(doc.data, pdf);
  assert.equal(doc.fileName, "passwd.pdf");
  assert.equal(doc.width, null);

  await assert.rejects(prepareReceipt(Buffer.alloc(500, 65), "x.txt"), {
    status: 400,
  });
  await assert.rejects(prepareReceipt(Buffer.alloc(50), "x.pdf"), {
    status: 400,
  });
  await assert.rejects(
    prepareReceipt(
      Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(11 * 1024 * 1024)]),
      "big.pdf",
    ),
    { status: 413 },
  );
  assert.equal(receiptFileName('a"b<c>\u0007.png', "image/png"), "abc.png");
  assert.equal(receiptFileName("", "application/pdf"), "سند.pdf");
});

test(
  "receipt in chat: both sides upload, only they and the chats monitor can open it",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const mk = (role: string, permissions: string[] = []) => ({
      id: randomUUID(),
      name: "سند " + role,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role: role as "customer" | "producer",
      permissions,
    });
    const customer = mk("customer"),
      family = mk("producer"),
      outsider = mk("customer"),
      monitor = mk("customer", ["chats"]);
    const users = [customer, family, outsider, monitor];
    const familyId = randomUUID();
    try {
      for (const u of users)
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,permissions,phone_verified_at) VALUES($1,$2,$3,$4,$5,now())",
          [u.id, u.name, u.phone, u.role, u.permissions],
        );
      const city = (await pool.query("SELECT id FROM jdatna.cities LIMIT 1"))
        .rows[0].id;
      await pool.query(
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة السند',$4,$5,'approved')",
        [familyId, family.id, "receipt-" + familyId, city, family.phone],
      );
      const { id } = await startConversation(customer, {
        producer: "receipt-" + familyId,
      });
      const pdf = Buffer.concat([
        Buffer.from("%PDF-1.7\n"),
        Buffer.alloc(400, 32),
      ]);
      const sent = await sendReceipt(customer, id, pdf, "تحويل.pdf", "");
      assert.equal(sent.body, "🧾 سند");
      assert.deepEqual(sent.receipt, {
        mime: "application/pdf",
        name: "تحويل.pdf",
        size: pdf.byteLength,
        width: null,
        height: null,
      });
      const back = await sendReceipt(
        family,
        id,
        await sharp({
          create: { width: 50, height: 40, channels: 3, background: "#fff" },
        })
          .png()
          .toBuffer(),
        "فاتورة.png",
        "فاتورة الطلب",
      );
      assert.equal(back.body, "فاتورة الطلب");
      assert.equal(back.receipt?.width, 50);
      const seen = (await conversationMessages(family, id)).messages.find(
        (m) => m.id === sent.id,
      );
      assert.equal(seen?.receipt?.name, "تحويل.pdf");
      assert.deepEqual((await receiptOf(family, id, sent.id)).data, pdf);
      assert.equal((await receiptOf(customer, id, back.id)).mime, "image/png");
      await assert.rejects(receiptOf(outsider, id, sent.id), { status: 404 });
      await assert.rejects(sendReceipt(outsider, id, pdf, "x.pdf", ""), {
        status: 404,
      });
      await assert.rejects(adminReceipt(customer, sent.id), { status: 403 });
      assert.equal((await adminReceipt(monitor, sent.id)).name, "تحويل.pdf");
    } finally {
      const ids = users.map((u) => u.id);
      await pool.query(
        "DELETE FROM jdatna.admin_audit_logs WHERE actor_id=ANY($1::uuid[])",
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
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
        [ids],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        ids,
      ]);
    }
  },
);
