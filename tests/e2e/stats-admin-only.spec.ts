import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * «إحصائيات المنصة» وعدادات الزوار للإدارة فقط (طلب المالك 2026-12-17): عضو الإدارة يراها في الموقع
 * العام بجلسته الشخصية (adminAccess)، والزائر والعضو العادي لا يرونها.
 */
test.describe("platform statistics are for managers only", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const adminId = randomUUID(),
    memberId = randomUUID();
  const adminToken = randomBytes(32).toString("hex"),
    memberToken = randomBytes(32).toString("hex");
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  let before: string | undefined;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'مدير الإحصاء',$2,'admin',now()),($3,'عضو عادي',$4,'customer',now())",
      [adminId, phone(), memberId, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour'),($3,$4,now()+interval '1 hour')",
      [sha(adminToken), adminId, sha(memberToken), memberId],
    );
    before = (
      await pool.query(
        "SELECT value FROM jdatna.site_settings WHERE key='setting.footer.stats'",
      )
    ).rows[0]?.value;
    await pool.query(
      "DELETE FROM jdatna.site_settings WHERE key='setting.footer.stats'",
    );
  });
  test.afterAll(async () => {
    await pool.query(
      "DELETE FROM jdatna.site_settings WHERE key='setting.footer.stats'",
    );
    if (before !== undefined)
      await pool.query(
        "INSERT INTO jdatna.site_settings(key,value) VALUES('setting.footer.stats',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",
        [before],
      );
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=ANY($1)", [
      [adminId, memberId],
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [adminId, memberId],
    ]);
    await pool.end();
  });

  test("managers always see them; others only when the setting is on", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(150_000);
    const stats = page.locator(".site-stats-wrap");
    // الزائر.
    await page.goto("/producers");
    await expect(page.locator("footer.site-footer")).toBeVisible();
    await expect(stats).toHaveCount(0);
    // العضو العادي.
    await context.addCookies([
      { name: "jdatna_session", value: memberToken, url: baseURL },
    ]);
    await page.goto("/producers");
    await expect(page.locator("footer.site-footer")).toBeVisible();
    await expect(stats).toHaveCount(0);
    // عضو الإدارة بجلسته الشخصية في الموقع العام.
    await context.clearCookies();
    await context.addCookies([
      { name: "jdatna_session", value: adminToken, url: baseURL },
    ]);
    await page.goto("/producers");
    await expect(stats).toBeVisible();
    await expect(
      page.getByRole("region", { name: "إحصاءات الزوار" }),
    ).toBeVisible();
    // المفتاح مفعّل: تظهر للجميع، ومنهم الزائر (الإعدادات تُقرأ من ذاكرة 60 ثانية، فننتظرها).
    await pool.query(
      "INSERT INTO jdatna.site_settings(key,value) VALUES('setting.footer.stats','on') ON CONFLICT(key) DO UPDATE SET value='on'",
    );
    await context.clearCookies();
    await expect(async () => {
      await page.goto("/producers");
      await expect(stats).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 90_000, intervals: [5000] });
  });
});
