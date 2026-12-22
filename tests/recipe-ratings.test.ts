import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../src/lib/types";

/**
 * تقييم الطبخة (طلب المالك 2026-12-19): العضو يقيّم الطبخة المنشورة من 1 إلى 5 مرة واحدة ويعدّله، والكاتب لا
 * يقيّم طبخته، والطبخة غير المنشورة لا تُقيَّم، والمتوسط وعدد المقيّمين يظهران مع الطبخة.
 */
test(
  "members rate a published recipe once and can change it; authors and unpublished recipes are refused",
  { skip: process.env.JDATNA_TEST_DB !== "true" },
  async () => {
    const { db } = await import("../src/server/db");
    const recipes = await import("../src/server/recipes");
    const pool = db();
    assert.match(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
      /^jdatna_test_/,
    );
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const [author, a, b] = [randomUUID(), randomUUID(), randomUUID()];
    const [published, pending] = [randomUUID(), randomUUID()];
    const as = (id: string) =>
      ({
        id,
        name: "x",
        role: "customer",
        permissions: [],
      }) as unknown as SessionUser;
    try {
      for (const id of [author, a, b])
        await pool.query(
          "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'عضو',$2,'customer',now())",
          [id, ph()],
        );
      await pool.query(
        `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,status,reviewed_at)
         VALUES($1,$3,'مرقوق','طحين وماء','يطبخ','أم سالم','approved',now()),
               ($2,$3,'جريش','جريش ولبن','يطبخ','أم سالم','pending',NULL)`,
        [published, pending, author],
      );
      assert.equal((await recipes.getRecipe(published, as(a)))?.rating, null);
      assert.deepEqual(
        await recipes.rateRecipe(as(a), published, { stars: 5 }),
        {
          rating: 5,
          ratingCount: 1,
          myStars: 5,
        },
      );
      assert.deepEqual(
        await recipes.rateRecipe(as(b), published, { stars: 2 }),
        {
          rating: 3.5,
          ratingCount: 2,
          myStars: 2,
        },
      );
      // تعديل التقييم لا يضيف مقيّمًا جديدًا.
      assert.deepEqual(
        await recipes.rateRecipe(as(a), published, { stars: 4 }),
        {
          rating: 3,
          ratingCount: 2,
          myStars: 4,
        },
      );
      const seen = await recipes.getRecipe(published, as(a));
      assert.equal(seen?.rating, 3);
      assert.equal(seen?.ratingCount, 2);
      assert.equal(seen?.myStars, 4);
      assert.equal((await recipes.getRecipe(published, null))?.myStars, null);
      const listed = (await recipes.publicRecipes("مرقوق")).find(
        (r) => r.id === published,
      );
      assert.equal(listed?.ratingCount, 2);
      await assert.rejects(
        recipes.rateRecipe(as(author), published, { stars: 5 }),
        (e: { status?: number }) => e.status === 403,
      );
      await assert.rejects(
        recipes.rateRecipe(as(a), pending, { stars: 5 }),
        (e: { status?: number }) => e.status === 404,
      );
      // الإعجاب (2026-12-19): مرة واحدة لكل عضو، والإلغاء يعيده، والكاتب لا يعجب بطبخته.
      assert.deepEqual(
        await recipes.likeRecipe(as(a), published, { on: true }),
        {
          likes: 1,
          liked: true,
        },
      );
      assert.deepEqual(
        await recipes.likeRecipe(as(a), published, { on: true }),
        {
          likes: 1,
          liked: true,
        },
      );
      assert.deepEqual(
        await recipes.likeRecipe(as(b), published, { on: true }),
        {
          likes: 2,
          liked: true,
        },
      );
      assert.equal((await recipes.getRecipe(published, as(a)))?.liked, true);
      assert.equal((await recipes.getRecipe(published, null))?.likes, 2);
      // من أعجب (2026-12-22): الأسماء للكاتب وللإدارة فقط.
      const likers = await recipes.recipeLikers(as(author), published);
      assert.equal(likers.length, 2);
      assert.ok(likers.every((l) => l.name === "عضو" && l.at));
      await assert.rejects(
        recipes.recipeLikers(as(a), published),
        (e: { status?: number }) => e.status === 403,
      );
      assert.equal(
        (
          await recipes.recipeLikers(
            { ...as(a), permissions: ["recipes"] } as unknown as SessionUser,
            published,
          )
        ).length,
        2,
      );
      assert.deepEqual(
        await recipes.likeRecipe(as(a), published, { on: false }),
        {
          likes: 1,
          liked: false,
        },
      );
      await assert.rejects(
        recipes.likeRecipe(as(author), published, { on: true }),
        (e: { status?: number }) => e.status === 403,
      );
      await assert.rejects(
        recipes.likeRecipe(as(a), pending, { on: true }),
        (e: { status?: number }) => e.status === 404,
      );
      // العدادات (2026-12-20): تنزيل PDF ومشاركة، بحد لكل زائر، وللطبخة المنشورة وحدها.
      assert.deepEqual(
        await recipes.countRecipe(published, { kind: "pdf" }, a),
        {
          pdfDownloads: 1,
          shares: 0,
        },
      );
      assert.deepEqual(
        await recipes.countRecipe(published, { kind: "share" }, b),
        { pdfDownloads: 1, shares: 1 },
      );
      const seenCounts = await recipes.getRecipe(published, null);
      assert.equal(seenCounts?.pdfDownloads, 1);
      assert.equal(seenCounts?.shares, 1);
      await assert.rejects(
        recipes.countRecipe(pending, { kind: "pdf" }, a),
        (e: { status?: number }) => e.status === 404,
      );
      await assert.rejects(recipes.countRecipe(published, { kind: "x" }, a));
      // المشاهدات (2026-12-20): كل فتح للزائر، لا للكاتب ولا لمحركات البحث.
      const { recordRecipeView } = await import("../src/server/views");
      const req = (agent: string) =>
        new Request("http://local/", {
          headers: { "user-agent": agent, "x-forwarded-for": "10.0.0.9" },
        });
      const phone = "Mozilla/5.0 (iPhone) Safari";
      assert.deepEqual(await recordRecipeView(req(phone), as(a), published), {
        views: 1,
      });
      assert.deepEqual(await recordRecipeView(req(phone), null, published), {
        views: 2,
      });
      assert.deepEqual(
        await recordRecipeView(req(phone), as(author), published),
        { views: 2 },
      );
      assert.deepEqual(
        await recordRecipeView(req("Googlebot/2.1"), null, published),
        { views: 2 },
      );
      assert.equal((await recipes.getRecipe(published, null))?.views, 2);
      await assert.rejects(
        recordRecipeView(req(phone), null, pending),
        (e: { status?: number }) => e.status === 404,
      );
      for (const stars of [0, 6, 2.5])
        await assert.rejects(recipes.rateRecipe(as(a), published, { stars }));
    } finally {
      await pool.query("DELETE FROM jdatna.recipes WHERE user_id=$1", [author]);
      await pool.query(
        "DELETE FROM jdatna.rate_limits WHERE key LIKE '%recipe-rate%'",
      );
      await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
        [author, a, b],
      ]);
    }
  },
);
