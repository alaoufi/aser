import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * قاعدة المالك (2026-11-26): كل جملة في الصفحات العامة من «نصوص الموقع»، فتعديلها من الإدارة
 * يظهر في الصفحة دون برمجة. «أسر منتجة تغطي منطقتك» وغيرها صارت مفاتيح p.home.*.
 * يُعدَّل هنا عنوان الرئيسية (p.home.t1) لأن اختبارًا آخر لا يعتمد عليه، فلا يتسابق اختباران.
 * قاعدة اختبار معزولة فقط.
 */
test.describe("public pages read their wording from the site texts", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const key = "text:p.home.t1";
  // قسم «أسر منتجة تغطي منطقتك» يظهر حين توجد أسرة؛ القاعدة المعزولة قد تبدأ فارغة (الفحص الكامل في CI).
  const owner = randomUUID(),
    family = randomUUID();
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const phone = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة النصوص',$2,'producer',now())",
      [owner, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة النصوص',$4,$5,'approved')",
      [family, owner, "texts-" + family, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible,price) VALUES($1,$2,'طبق النصوص','وصف','طبق','available',true,25)",
      [randomUUID(), family],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [owner]);
    await pool.end();
  });

  test("the home heading follows the edited text", async ({ page }, info) => {
    // المفتاح مشترك بين المشروعين، فيكفي مشروع واحد كي لا يتسابقا عليه.
    test.skip(info.project.name !== "desktop", "Desktop only");
    try {
      await page.goto("/");
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "أكلات جدتنا وأصالة الماضي",
        }),
      ).toBeAttached();
      await expect(
        page.getByRole("heading", { name: "أسر منتجة تغطي منطقتك" }),
      ).toBeVisible();

      await pool.query(
        "INSERT INTO jdatna.site_settings(key,value) VALUES($1,'عنوان معدّل للاختبار') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value",
        [key],
      );
      await page.reload();
      await expect(
        page.getByRole("heading", { level: 1, name: "عنوان معدّل للاختبار" }),
      ).toBeAttached();
    } finally {
      await pool.query("DELETE FROM jdatna.site_settings WHERE key=$1", [key]);
    }
  });
});
