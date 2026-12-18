import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18): العميل ينضم بنفسه ويخرج، والأسرة تدعو من تعامل معها
 * فقط، ومع كل طلب منتج تصل دعوة (مرة، ولا تعود لمن رفض)، والرسالة تصل المنضمين وحدهم بحد يومي.
 */
test(
  "customers join or accept an invite, families message only their list, once a day",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const interest = await import("../src/server/interest");
    const { setPushTransport } = await import("../src/server/push");
    setPushTransport(async () => {});
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const tag = randomUUID().slice(0, 6);
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const [owner, joiner, buyer, stranger] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const [family, product] = [randomUUID(), randomUUID()];
    const users = [owner, joiner, buyer, stranger];
    const as = (id: string, role = "customer") =>
      ({ id, name: "x", role, permissions: [] }) as unknown as SessionUser;
    const notes = async (id: string) =>
      (
        await pool.query(
          "SELECT title,url FROM jdatna.notifications WHERE user_id=$1 ORDER BY created_at",
          [id],
        )
      ).rows as { title: string; url: string }[];
    const settle = () => new Promise((r) => setTimeout(r, 400));
    try {
      await pool.query(
        `INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES
         ($1,'صاحبة الأسرة',$5,'producer',now()),($2,'سارة',$6,'customer',now()),
         ($3,'نورة',$7,'customer',now()),($4,'غريب',$8,'customer',now())`,
        [...users, ph(), ph(), ph(), ph()],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,trade_name,city_id,phone,status)
         VALUES($1,$2,$3,'الاسم الحقيقي',$4,$5,$6,'approved')`,
        [family, owner, "int-" + tag, `مطبخ ${tag}`, city, ph()],
      );
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status)
         VALUES($1,$2,'كليجا','و',20,'علبة','available')`,
        [product, family],
      );

      // ينضم بنفسه، والأسرة لا تنضم لقائمتها.
      let state = await interest.setInterest(as(joiner), {
        producer: family,
        join: true,
      });
      assert.equal(state.status, "member");
      assert.equal(state.family, `مطبخ ${tag}`);
      await assert.rejects(
        interest.setInterest(as(owner, "producer"), {
          producer: family,
          join: true,
        }),
        { status: 400 },
      );

      // طلب منتج: دعوة مرة واحدة، تفتح صفحة الأسرة.
      await pool.query(
        `INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,start_date,end_date)
         VALUES($1,$2,'h',$3,$4,$5,'{}','نورة',$6,1,current_date,current_date)`,
        [randomUUID(), randomUUID(), buyer, family, product, ph()],
      );
      await interest.inviteAfterOrder(buyer, family);
      await interest.inviteAfterOrder(buyer, family);
      await settle();
      const invites = (await notes(buyer)).filter((n) =>
        n.url.includes("interest=invite"),
      );
      assert.equal(invites.length, 1);
      assert.equal(invites[0].title, `دعوة من أسرة مطبخ ${tag}`);
      assert.equal(
        (await interest.interestState(family, as(buyer))).status,
        "invited",
      );

      // الأسرة ترى المنضم والمدعو، ولا تدعو غريبًا لم يتعامل معها.
      let board = await interest.familyInterest(as(owner, "producer"));
      assert.deepEqual(
        board.members.map((m) => m.id),
        [joiner],
      );
      assert.deepEqual(
        board.invited.map((m) => m.id),
        [buyer],
      );
      await assert.rejects(
        interest.inviteContact(as(owner, "producer"), { user: stranger }),
        { status: 404 },
      );

      // الرسالة تصل المنضم وحده (لا المدعو)، وتفتح المنتج.
      const sent = await interest.sendInterestMessage(as(owner, "producer"), {
        title: "كليجا طازجة",
        body: "وصلت دفعة جديدة",
        product,
      });
      assert.equal(sent.delivered, 1);
      assert.equal(sent.remaining, 0);
      await settle();
      const got = (await notes(joiner)).filter((n) =>
        n.title.includes("كليجا طازجة"),
      );
      assert.deepEqual(got, [
        {
          title: `أسرة مطبخ ${tag}: كليجا طازجة`,
          url: `/products/${product}`,
        },
      ]);
      assert.ok(
        !(await notes(buyer)).some((n) => n.title.includes("كليجا طازجة")),
      );
      // الحد اليومي: رسالة واحدة.
      await assert.rejects(
        interest.sendInterestMessage(as(owner, "producer"), {
          title: "ثانية",
          body: "نص",
        }),
        { status: 429 },
      );

      // يرفض الدعوة فلا تعود مع طلب جديد، وتستطيع الأسرة دعوته بنفسها.
      await interest.setInterest(as(buyer), { producer: family, join: false });
      await interest.inviteAfterOrder(buyer, family);
      assert.equal(
        (await interest.interestState(family, as(buyer))).status,
        "declined",
      );
      board = await interest.inviteContact(as(owner, "producer"), {
        user: buyer,
      });
      assert.deepEqual(
        board.invited.map((m) => m.id),
        [buyer],
      );
      // المنضم يخرج.
      state = await interest.setInterest(as(joiner), {
        producer: family,
        join: false,
      });
      assert.equal(state.status, "declined");
      assert.equal(state.members, 0);
    } finally {
      setPushTransport(null);
      await pool.query(
        "DELETE FROM jdatna.notifications WHERE user_id=ANY($1)",
        [users],
      );
      await pool.query(
        "DELETE FROM jdatna.order_requests WHERE producer_id=$1",
        [family],
      );
      await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [users]);
    }
  },
);
