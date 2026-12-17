import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * إعلان «مكتبة أكلات جدتنا» المتحرك تحت بطاقات الأسر في الرئيسية (طلب المالك 2026-12-18):
 * يظهر بأحدث أسماء الطبخات المعتمدة، ويفتح المكتبة، ويثبت لمن اختار «تقليل الحركة».
 */
test.describe("recipes library ad on the home page", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const userId = randomUUID(),
    recipeId = randomUUID(),
    producerId = randomUUID();
  const title = "طبخة الإعلان " + recipeId.slice(0, 6);
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'كاتب الإعلان',$2,'producer',now())",
      [userId, phone],
    );
    // أسرة معتمدة واحدة على الأقل حتى يظهر قسم الأسر.
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الإعلان',$4,$5,'approved')",
      [producerId, userId, "ad-" + producerId.slice(0, 8), city, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,benefits,notes,author_name,use_real_name,allow_share,status,review_note,reviewed_at) VALUES($1,$2,$3,'مكونات','طريقة','','','كاتب الإعلان',false,true,'approved','',now())",
      [recipeId, userId, title],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.recipes WHERE id=$1", [recipeId]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      producerId,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [userId]);
    await pool.end();
  });

  test("the ad sits under the family cards, names recent recipes, moves, and opens the library", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    // أسماء الطبخات تُحفظ دقيقة في الذاكرة: ننتظر ظهور الجديدة.
    const ad = page.getByRole("complementary", {
      name: /مكتبة/,
    });
    await expect(async () => {
      await page.goto("/");
      await expect(ad.locator(".recipes-ad-track")).toContainText(title, {
        timeout: 2000,
      });
    }).toPass({ timeout: 90_000, intervals: [5000] });
    // تحت بطاقات الأسر.
    const cards = await page
      .locator(".home-producers .producer-grid")
      .last()
      .boundingBox();
    const box = await ad.boundingBox();
    expect(box!.y).toBeGreaterThan(cards!.y + cards!.height - 1);
    // متحرك: الشريط يتحرك فعلًا.
    const track = ad.locator(".recipes-ad-track");
    expect(await track.evaluate((e) => getComputedStyle(e).animationName)).toBe(
      "recipes-ad-scroll",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await ad.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/recipes-ad-${test.info().project.name}.png`,
    });
    await expect(ad.getByRole("link", { name: "أضف طبختك" })).toBeVisible();
    await expect(ad.locator(".recipes-ad-cta")).toHaveText("تصفّح المكتبة ←");
    await ad.locator(".recipes-ad-main").click();
    await expect(page).toHaveURL(/\/recipes$/);
  });

  test("reduced motion keeps the ad still", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    const track = page.locator(".recipes-ad-track");
    if (await track.count())
      expect(
        await track.evaluate((e) => getComputedStyle(e).animationName),
      ).toBe("none");
    await expect(page.locator(".recipes-ad")).toBeVisible();
    await context.close();
  });
});
