import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * الانضمام لـ«قائمة المهتمين مع أسرة …» والخروج منها (ملاحظة المالك 2026-12-18): رسالة أسفل الشاشة بمعناها
 * («تمت إضافتك في …» لا «تم الحفظ»)، وتأكيد الخروج داخل الصفحة بتصميم الموقع لا نافذة المتصفح.
 */
test.describe("joining and leaving a family's interest list", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const owner = randomUUID(),
    member = randomUUID(),
    family = randomUUID();
  const slug = "join-" + family.slice(0, 8);
  const token = randomBytes(32).toString("hex");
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
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'صاحبة الأسرة',$2,'producer',now()),($3,'سارة',$4,'customer',now())",
      [owner, phone(), member, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,trade_name,city_id,phone,status) VALUES($1,$2,$3,'الاسم الحقيقي','لمة التجربة',$4,$5,'approved')",
      [family, owner, slug, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [sha(token), member],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=$1", [member]);
    await pool.query("DELETE FROM jdatna.view_seen WHERE target_id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.view_counts WHERE target_id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [owner, member],
    ]);
    await pool.end();
  });

  test("the toast names the list, and leaving asks inside the page", async ({
    page,
    context,
    baseURL,
  }) => {
    await pool.query("DELETE FROM jdatna.interest_members WHERE user_id=$1", [
      member,
    ]);
    const dialogs: string[] = [];
    page.on("dialog", (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    await context.addCookies([
      { name: "jdatna_session", value: token, url: baseURL },
    ]);
    await page.goto(`/producers/${slug}`);
    await page
      .getByRole("button", {
        name: "انضم لقائمة المهتمين مع أسرة لمة التجربة",
      })
      .click();
    await expect(page.locator(".save-toast")).toContainText(
      "تمت إضافتك في قائمة المهتمين مع أسرة لمة التجربة",
    );
    const joined = page.getByRole("button", {
      name: "✓ في قائمة المهتمين مع أسرة لمة التجربة",
    });
    await expect(joined).toBeVisible();
    // الخروج: تأكيد داخل الصفحة، و«أبقى في القائمة» يلغيه.
    await joined.click();
    const box = page.locator(".interest-box");
    await expect(box.getByRole("alert")).toContainText(
      "تخرج من قائمة المهتمين مع أسرة لمة التجربة؟",
    );
    await box.getByRole("button", { name: "أبقى في القائمة" }).click();
    await expect(joined).toBeVisible();
    await joined.click();
    await box.getByRole("button", { name: "نعم، أخرجني" }).click();
    await expect(page.locator(".save-toast")).toContainText(
      "خرجت من قائمة المهتمين مع أسرة لمة التجربة",
    );
    await expect(
      page.getByRole("button", {
        name: "انضم لقائمة المهتمين مع أسرة لمة التجربة",
      }),
    ).toBeVisible();
    expect(dialogs).toEqual([]);
    expect(
      (
        await pool.query(
          "SELECT status FROM jdatna.interest_members WHERE producer_id=$1 AND user_id=$2",
          [family, member],
        )
      ).rows[0].status,
    ).toBe("declined");
  });
});
