import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * الإعجاب بالمنتج (طلب المالك 2026-12-17، قاعدة اختبار معزولة):
 * الزائر يرى العدد ويُدعى للدخول؛ العضو يعجب ثم يتراجع والعدد يطابق قاعدة البيانات؛
 * وصاحب المنتج يرى العدد بلا زر.
 */
test.describe("like a product", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const owner = randomUUID(),
    member = randomUUID(),
    family = randomUUID(),
    product = randomUUID();
  const slug = "plike-" + family.slice(0, 8);
  const memberToken = randomBytes(32).toString("hex"),
    ownerToken = randomBytes(32).toString("hex");
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'صاحبة الأسرة',$2,'producer',now()),($3,'عضو متابع',$4,'customer',now())",
      [owner, phone(), member, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,created_at) VALUES($1,$2,$3,'أسرة الإعجاب',$4,$5,'approved','2026-01-10T09:00:00Z')",
      [family, owner, slug, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق الإعجاب','وصف',20,'طبق','available')",
      [product, family],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour'),($3,$4,now()+interval '1 hour')",
      [sha(memberToken), member, sha(ownerToken), owner],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=ANY($1)", [
      [owner, member],
    ]);
    await pool.query("DELETE FROM jdatna.view_seen WHERE target_id=ANY($1)", [
      [family, product],
    ]);
    await pool.query("DELETE FROM jdatna.view_counts WHERE target_id=ANY($1)", [
      [family, product],
    ]);
    await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [owner, member],
    ]);
    await pool.end();
  });
  const likes = async () =>
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM jdatna.product_likes WHERE product_id=$1",
        [product],
      )
    ).rows[0].n;

  test("guest is invited to log in; a member likes and undoes; the owner has no button", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto(`/products/${product}`);
    const box = page.locator(".product-like");
    await expect(box).toContainText("0 إعجاب");
    await box.getByRole("button", { name: "♡ سجّل إعجابك" }).click();
    await expect(page.getByText("سجّل الدخول لتعجب بالمنتج")).toBeVisible();
    expect(await likes()).toBe(0);

    await context.addCookies([
      { name: "jdatna_session", value: memberToken, url: baseURL },
    ]);
    await page.goto(`/products/${product}`);
    await box.getByRole("button", { name: "♡ سجّل إعجابك" }).click();
    await expect(
      box.getByRole("button", { name: "♥ ألغِ إعجابك" }),
    ).toBeVisible();
    await expect(box).toContainText("1 إعجاب");
    expect(await likes()).toBe(1);
    await page.screenshot({
      path: `test-results/product-like-${test.info().project.name}.png`,
    });
    // يبقى بعد إعادة التحميل، ثم يتراجع.
    await page.reload();
    await box.getByRole("button", { name: "♥ ألغِ إعجابك" }).click();
    await expect(
      box.getByRole("button", { name: "♡ سجّل إعجابك" }),
    ).toBeVisible();
    await expect(box).toContainText("0 إعجاب");
    expect(await likes()).toBe(0);
    await box.getByRole("button", { name: "♡ سجّل إعجابك" }).click();
    await expect(box).toContainText("1 إعجاب");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // بطاقة المنتج في صفحة الأسرة تعرض العدد نفسه.
    await page.goto(`/producers/${slug}`);
    const card = page.locator(`a.product-card[href="/products/${product}"]`);
    await expect(card.locator(".card-likes")).toContainText("♥ 1");
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/card-likes-${test.info().project.name}.png`,
    });

    // صاحبة المنتج: العدد بلا زر، والخادم يرفض إعجابها بمنتجها.
    await context.clearCookies();
    await context.addCookies([
      { name: "jdatna_session", value: ownerToken, url: baseURL },
    ]);
    await page.goto(`/products/${product}`);
    await expect(box).toContainText("1 إعجاب");
    await expect(box.getByRole("button")).toHaveCount(0);
    const res = await page.request.post("/api/product-likes", {
      data: { product, on: true },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(400);
  });
});
