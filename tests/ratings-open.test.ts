import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/server/db";
import { rate, ratingView } from "../src/server/ratings";
import { answerReceipt, pendingReceipts } from "../src/server/order-receipts";

/**
 * مسار الاستلام والتقييم (المالك 2026-12-13):
 * - التقييم في أي وقت ولو بلا طلب مع القسم: مرة لكل مقيِّم وهدف، تُعدَّل ولا تضيف صوتًا.
 * - الأسرة تقيّم العميل بلا طلب إن كانت بينهما محادثة فقط.
 * - المقيَّم يُبلَّغ فورًا، وتأكيد العميل للاستلام يُبلغ الأسرة، حتى لطلبات صفحة المنتج.
 */
test(
  "isolated open ratings: rate any time with the oath, edit once, notify the rated party; receipts cover product-page orders",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const pool = db();
    assert.ok(
      (await pool.query("SELECT current_database() AS n")).rows[0].n.startsWith(
        "jdatna_test_",
      ),
    );
    const mk = (role: "customer" | "producer", name: string) => ({
      id: randomUUID(),
      name,
      phone: "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      role,
    });
    const owner = mk("producer", "أسرة مفتوحة"),
      visitor = mk("customer", "زائر بلا طلب"),
      chatter = mk("customer", "عميل محادثة"),
      buyer = mk("customer", "مشتري صفحة المنتج");
    const users = [owner, visitor, chatter, buyer];
    const familyId = randomUUID(),
      productId = randomUUID(),
      orderId = randomUUID();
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
        "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
        [familyId, owner.id, "open-" + familyId, owner.name, city, owner.phone],
      );
      await pool.query(
        "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق مفتوح','',20,'صحن','available')",
        [productId, familyId],
      );
      const bell = async (uid: string) =>
        (
          await pool.query(
            "SELECT title,body FROM jdatna.notifications WHERE user_id=$1 ORDER BY created_at",
            [uid],
          )
        ).rows as { title: string; body: string }[];

      // زائر بلا طلب يقيّم الأسرة مع القسم.
      const first = await ratingView(visitor, {
        kind: "family",
        target: familyId,
      });
      assert.equal(first.canRate, true);
      assert.equal(first.open, true);
      assert.equal(first.editing, false);
      assert.match(first.oath ?? "", /أقسم/);
      await assert.rejects(
        rate(visitor, { kind: "family", target: familyId, stars: 2 }),
      );
      await rate(visitor, {
        kind: "family",
        target: familyId,
        stars: 2,
        comment: "أول",
        oath: true,
      });
      // التعديل لا يضيف تقييمًا ثانيًا.
      await rate(visitor, {
        kind: "family",
        target: familyId,
        stars: 4,
        comment: "معدّل",
        oath: true,
      });
      const rows = (
        await pool.query(
          "SELECT stars,comment,order_id,rater_role FROM jdatna.ratings WHERE rater_id=$1",
          [visitor.id],
        )
      ).rows;
      assert.deepEqual(rows, [
        { stars: 4, comment: "معدّل", order_id: null, rater_role: "member" },
      ]);
      const edit = await ratingView(visitor, {
        kind: "family",
        target: familyId,
      });
      assert.equal(edit.editing, true);
      assert.deepEqual(edit.mine, { stars: 4, comment: "معدّل" });
      // صاحبة الأسرة أُبلغت، والتعديل يحدّث الإشعار نفسه (الوسم واحد) لا يكرره.
      const ownerBell = await bell(owner.id);
      assert.equal(ownerBell.length, 1);
      assert.match(ownerBell[0].title, /★4/);
      assert.match(ownerBell[0].body, /زائر بلا طلب/);

      // الأسرة تقيّم العميل بلا طلب فقط إن كانت بينهما محادثة.
      await assert.rejects(
        rate(owner, {
          kind: "member",
          target: chatter.id,
          stars: 5,
          oath: true,
        }),
        { status: 403 },
      );
      await pool.query(
        "INSERT INTO jdatna.conversations(id,customer_id,producer_id) VALUES($1,$2,$3)",
        [randomUUID(), chatter.id, familyId],
      );
      assert.equal(
        (await ratingView(owner, { kind: "member", target: chatter.id }))
          .canRate,
        true,
      );
      await rate(owner, {
        kind: "member",
        target: chatter.id,
        stars: 5,
        oath: true,
      });
      assert.match((await bell(chatter.id)).at(-1)?.title ?? "", /★5/);
      // المنتج يبقى بعد التسليم فقط.
      await assert.rejects(
        rate(visitor, {
          kind: "product",
          target: productId,
          stars: 5,
          oath: true,
        }),
        { status: 403 },
      );

      // طلب صفحة المنتج (بلا محادثة) بعد «تم التسليم»: يُسأل العميل عن الاستلام.
      await pool.query(
        "INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,meal,start_date,end_date,status) VALUES($1,$2,'h',$3,$4,$5,'{\"productName\":\"طبق مفتوح\"}','مشتري','+966500000000',1,'lunch',current_date+1,current_date+1,'completed')",
        [orderId, randomUUID(), buyer.id, familyId, productId],
      );
      const pending = (await pendingReceipts(buyer)).find(
        (p) => p.orderId === orderId,
      );
      assert.ok(pending, "طلب صفحة المنتج في أسئلة الاستلام");
      assert.equal(pending.conversationId, null);
      assert.equal(pending.side, "customer");
      // الأسرة تنتظر تأكيد العميل.
      assert.equal(
        (await pendingReceipts(owner)).find((p) => p.orderId === orderId)
          ?.waiting,
        true,
      );
      const before = (await bell(owner.id)).length;
      await answerReceipt(buyer, { orderId, done: true });
      const after = await bell(owner.id);
      assert.equal(after.length, before + 1);
      assert.match(after.at(-1)?.body ?? "", /مشتري صفحة المنتج/);
      // بعد التأكيد: الأسرة تقيّم العميل لهذا الطلب.
      const familySide = (await pendingReceipts(owner)).find(
        (p) => p.orderId === orderId,
      );
      assert.equal(familySide?.waiting, false);
      assert.deepEqual(familySide?.rate, [
        { kind: "member", target: buyer.id },
      ]);
    } finally {
      await pool.query(
        "DELETE FROM jdatna.ratings WHERE rater_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.order_receipts WHERE order_id=$1", [
        orderId,
      ]);
      await pool.query(
        "DELETE FROM jdatna.order_requests WHERE producer_id=$1",
        [familyId],
      );
      await pool.query(
        "DELETE FROM jdatna.conversations WHERE producer_id=$1",
        [familyId],
      );
      await pool.query("DELETE FROM jdatna.products WHERE id=$1", [productId]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        familyId,
      ]);
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1::uuid[])",
        [users.map((u) => u.id)],
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
        users.map((u) => u.id),
      ]);
    }
  },
);
