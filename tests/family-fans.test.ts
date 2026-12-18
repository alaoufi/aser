import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * المعجبون والمتابعون (طلب المالك 2026-12-18): الأسرة يصلها «إعجاب من …» و«متابعة من …» مرة لكل
 * إعجاب أو متابعة جديدة، وتوقف ما تختاره من إشعارات التقييم والإعجاب والمتابعة، وتبقى الأسماء ظاهرة لها.
 */
test(
  "a family is notified of new likes and follows by name, can mute each kind, and still sees its fans",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const social = await import("../src/server/family-social");
    const { setPushTransport } = await import("../src/server/push");
    setPushTransport(async () => ({ statusCode: 201 }) as never);
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const [owner, fan, family, product] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    const fanUser = {
      id: fan,
      name: "سارة",
      role: "customer",
    } as unknown as SessionUser;
    const ownerUser = {
      id: owner,
      name: "أسرة",
      role: "producer",
    } as unknown as SessionUser;
    const mine = async () =>
      (
        await pool.query(
          "SELECT title,body,url FROM jdatna.notifications WHERE user_id=$1 ORDER BY created_at",
          [owner],
        )
      ).rows as { title: string; body: string; url: string }[];
    try {
      await pool.query(
        `INSERT INTO jdatna.users(id,name,phone,role,permissions,phone_verified_at) VALUES
         ($1,'أسرة',$3,'producer','{}',now()),($2,'سارة',$4,'customer','{}',now())`,
        [owner, fan, ph(), ph()],
      );
      const city = (
        await pool.query(
          "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
        )
      ).rows[0].id;
      await pool.query(
        `INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status)
         VALUES($1,$2,$3,'أسرة المعجبين',$4,$5,'approved')`,
        [family, owner, "fans-" + family.slice(0, 8), city, ph()],
      );
      await pool.query(
        `INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status)
         VALUES($1,$2,'مرقوق','و',30,'صحن','available')`,
        [product, family],
      );

      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "follow",
        on: true,
      });
      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "like",
        on: true,
      });
      await social.setProductLike(fanUser, { product, on: true });
      // الإعجاب نفسه مرة ثانية لا يُكرر الإشعار.
      await social.setProductLike(fanUser, { product, on: true });
      // الإشعار يُرسل دون انتظار؛ ننتظر حفظه.
      for (let i = 0; i < 60 && (await mine()).length < 3; i++)
        await new Promise((r) => setTimeout(r, 50));
      let got = await mine();
      assert.deepEqual(
        got.map((n) => n.body).sort(),
        [
          "بدأ سارة متابعة أسرتك.",
          "أعجب سارة بأسرتك.",
          "أعجب سارة بمنتجك «مرقوق».",
        ].sort(),
      );
      assert.ok(got.every((n) => n.url === "/dashboard/fans"));

      // إيقاف إشعار الإعجاب: لا إشعار بعد التراجع والإعجاب من جديد، والمتابعة تصل.
      await social.setNotificationMute(ownerUser, { kind: "like", on: false });
      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "like",
        on: false,
      });
      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "like",
        on: true,
      });
      await social.setNotificationMute(ownerUser, {
        kind: "follow",
        on: false,
      });
      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "follow",
        on: false,
      });
      await social.setFamilySocial(fanUser, {
        producer: family,
        kind: "follow",
        on: true,
      });
      await new Promise((r) => setTimeout(r, 300));
      got = await mine();
      assert.equal(got.length, 3, "muted kinds send nothing");

      // القوائم تبقى ظاهرة مع الإيقاف.
      const fans = await social.familyFans(ownerUser);
      assert.deepEqual(
        fans.followers.map((f) => f.name),
        ["سارة"],
      );
      assert.deepEqual(
        fans.likes.map((f) => f.name),
        ["سارة"],
      );
      assert.deepEqual(
        fans.productLikes.map((f) => [f.name, f.product]),
        [["سارة", "مرقوق"]],
      );
      assert.deepEqual([...fans.mutes].sort(), ["follow", "like"]);

      // إعادة التشغيل، ولا يرى غير الأسرة القوائم.
      const back = await social.setNotificationMute(ownerUser, {
        kind: "like",
        on: true,
      });
      assert.deepEqual(back.mutes, ["follow"]);
      await assert.rejects(social.familyFans(fanUser), /لا يوجد ملف أسرة/);
      assert.equal(await social.isMuted(owner, "rating"), false);
    } finally {
      setPushTransport(null);
      await pool.query("DELETE FROM jdatna.notifications WHERE user_id=$1", [
        owner,
      ]);
      await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
        [owner, fan],
      ]);
    }
  },
);
