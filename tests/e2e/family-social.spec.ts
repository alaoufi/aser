import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * متابعة الأسرة والإعجاب بها وإحصائيتها (طلب المالك 2026-12-17، قاعدة اختبار معزولة):
 * الزائر يرى الأعداد ويُدعى للدخول؛ العضو يتابع ويعجب ثم يتراجع والأعداد تطابق قاعدة البيانات؛
 * وصاحب الأسرة لا يرى الزرين على صفحته.
 */
test.describe("follow and like a family, with its statistics", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const owner = randomUUID(),
    member = randomUUID(),
    family = randomUUID(),
    product = randomUUID();
  const slug = "social-" + family.slice(0, 8);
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
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,created_at) VALUES($1,$2,$3,'أسرة المتابعة',$4,$5,'approved','2026-01-10T09:00:00Z')",
      [family, owner, slug, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق المتابعة','وصف',20,'طبق','available')",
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
  const counts = async () =>
    (
      await pool.query(
        "SELECT (SELECT count(*)::int FROM jdatna.family_follows WHERE producer_id=$1) AS f,(SELECT count(*)::int FROM jdatna.family_likes WHERE producer_id=$1) AS l",
        [family],
      )
    ).rows[0];

  test("guest sees the numbers; a member follows, likes and undoes; the owner has no buttons", async ({
    page,
    context,
    baseURL,
  }) => {
    await page.goto(`/producers/${slug}`);
    const stats = page.getByLabel("إحصائية الأسرة");
    const tile = (name: string) =>
      stats.locator("div", { has: page.getByText(name, { exact: true }) });
    await expect(tile("المتابعون")).toContainText("0");
    await expect(tile("المنتجات")).toContainText("1");
    await expect(tile("الطلبات")).toContainText("0");
    await expect(tile("انضمت للمنصة")).toContainText("10 يناير 2026");
    // الزائر: الضغط يدعوه للدخول ولا يُحفظ شيء.
    await page.getByRole("button", { name: "➕ اضغط للمتابعة" }).click();
    await expect(
      page.getByText("سجّل الدخول لتتابع الأسرة وتعجب بها"),
    ).toBeVisible();
    expect(await counts()).toEqual({ f: 0, l: 0 });

    // العضو يتابع ويعجب.
    await context.addCookies([
      { name: "jdatna_session", value: memberToken, url: baseURL },
    ]);
    await page.goto(`/producers/${slug}`);
    await page.getByRole("button", { name: "➕ اضغط للمتابعة" }).click();
    await expect(
      page.getByRole("button", { name: "✓ تمت متابعتك" }),
    ).toBeVisible();
    // الرسالة بمعناها لا «تم الحفظ» (طلب المالك 2026-12-19).
    await expect(page.locator(".save-toast")).toHaveText("✓ تمت المتابعة");

    await expect(tile("المتابعون")).toContainText("1");
    await page.getByRole("button", { name: "♡ سجّل إعجابك" }).click();
    await expect(
      page.getByRole("button", { name: "♥ ألغِ إعجابك" }),
    ).toBeVisible();
    await expect(page.locator(".save-toast")).toHaveText("✓ تم تسجيل إعجابك");
    await expect(tile("الإعجابات")).toContainText("1");
    expect(await counts()).toEqual({ f: 1, l: 1 });
    await page.screenshot({
      path: `test-results/family-social-${test.info().project.name}.png`,
    });
    // تبقى بعد إعادة التحميل، ثم يتراجع عن المتابعة.
    await page.reload();
    await page.getByRole("button", { name: "✓ تمت متابعتك" }).click();
    await expect(
      page.getByRole("button", { name: "➕ اضغط للمتابعة" }),
    ).toBeVisible();
    await expect(page.locator(".save-toast")).toHaveText("✓ تم إلغاء المتابعة");
    await expect(tile("المتابعون")).toContainText("0");
    expect(await counts()).toEqual({ f: 0, l: 1 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    // صاحبة الأسرة: الأعداد بلا زرّين، والخادم يرفض متابعتها لنفسها.
    await context.clearCookies();
    await context.addCookies([
      { name: "jdatna_session", value: ownerToken, url: baseURL },
    ]);
    await page.goto(`/producers/${slug}`);
    await expect(tile("الإعجابات")).toContainText("1");
    await expect(
      page.getByRole("button", { name: "➕ اضغط للمتابعة" }),
    ).toHaveCount(0);
    const res = await page.request.post("/api/family-social", {
      data: { producer: family, kind: "follow", on: true },
      headers: { origin: new URL(page.url()).origin },
    });
    expect(res.status()).toBe(400);
  });
});
