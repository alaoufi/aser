import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * حفظ موقع التوصيل فعليًا في قاعدة الاختبار (بلاغ المالك 2026-12-21: «عند التسجيل ما يحفظ، إذا طلعت ورجعت
 * حصلته ما حفظ»): الحفظ من شريط أول دخول برسالة تسمّي المكان، ويبقى بعد إعادة التحميل، ويُعدَّل من «معلوماتي».
 */
test.use({
  geolocation: { latitude: 24.81, longitude: 46.61 },
  permissions: ["geolocation"],
});
test.describe("delivery location really saves", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const user = randomUUID(),
    token = randomBytes(32).toString("hex");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'عميل جديد',$2,'customer',now())",
      [
        user,
        "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0"),
      ],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [createHash("sha256").update(token).digest("hex"), user],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.member_locations WHERE user_id=$1", [
      user,
    ]);
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=$1", [user]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user]);
    await pool.end();
  });

  test("saved from the first-visit bar, kept after reload, and edited from my info", async ({
    page,
    context,
    baseURL,
  }) => {
    await pool.query("DELETE FROM jdatna.member_locations WHERE user_id=$1", [
      user,
    ]);
    await context.addCookies([
      {
        name: "jdatna_session",
        value: token,
        domain: new URL(baseURL ?? "http://127.0.0.1:3000").hostname,
        path: "/",
      },
    ]);
    await page.goto("/");
    const prompt = page.getByRole("region", { name: /حدد موقع التوصيل/ });
    await expect(prompt).toBeVisible({ timeout: 20_000 });
    await prompt.getByRole("button", { name: "حدد الآن" }).click();
    await prompt
      .getByRole("combobox", { name: "المنطقة", exact: true })
      .selectOption({ label: "الرياض" });
    await prompt
      .getByRole("combobox", { name: "المدينة", exact: true })
      .selectOption({ label: "الرياض" });
    await prompt.getByRole("button", { name: "استخدم موقعي الحالي" }).click();
    await prompt.getByRole("button", { name: "حفظ موقعي" }).click();
    // رسالة بعد قراءة المحفوظ من الخادم، بمكانه.
    await expect(page.locator(".save-toast")).toContainText(
      "✓ حُفظ موقعك في حسابك: الرياض",
    );
    await expect(prompt).toHaveCount(0);
    expect(
      (
        await pool.query(
          "SELECT city_id,lat,lng FROM jdatna.member_locations WHERE user_id=$1",
          [user],
        )
      ).rows,
    ).toEqual([{ city_id: "riyadh", lat: 24.81, lng: 46.61 }]);
    // «طلعت ورجعت»: يبقى محفوظًا.
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(prompt).toHaveCount(0);
    await page.goto("/me");
    const card = page.locator("#my-location");
    await expect(card).toContainText("موقعك المحفوظ: الرياض");
    // التعديل من «معلوماتي» يُحفظ كذلك.
    await card.getByRole("button", { name: /تغيير موقعي/ }).click();
    await card.getByRole("textbox", { name: /الحي/ }).fill("الملقا");
    await card.getByRole("button", { name: "حفظ موقعي" }).click();
    await expect(page.locator(".save-toast")).toContainText(
      "✓ حُفظ موقعك في حسابك: الملقا، الرياض",
    );
    await page.reload();
    await expect(page.locator("#my-location")).toContainText("الملقا");
    expect(
      (
        await pool.query(
          "SELECT district FROM jdatna.member_locations WHERE user_id=$1",
          [user],
        )
      ).rows[0].district,
    ).toBe("الملقا");
  });
});
