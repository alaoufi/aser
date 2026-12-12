import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * تاريخ ووقت إضافة المنتج، وتاريخ تسجيل الأسرة (طلب المالك 2026-12-13): بتوقيت الرياض، ومطابقان للقاعدة.
 */
test.describe("product added date and family join date", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const userId = randomUUID(),
    producerId = randomUUID(),
    productId = randomUUID();
  let pool: Pool;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (
        (await pool.query("SELECT current_database() AS n")).rows[0].n as string
      ).startsWith("jdatna_test_"),
    ).toBe(true);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'تاريخ',$2,'producer',now())",
      [userId, phone],
    );
    // 2026-03-05 21:30 UTC = 6 مارس 12:30 ص بتوقيت الرياض: يتأكد من المنطقة الزمنية.
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,created_at) VALUES($1,$2,$3,'أسرة التاريخ',$4,$5,'approved','2026-01-10T09:00:00Z')",
      [producerId, userId, "dates-" + producerId, city, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status,created_at) VALUES($1,$2,'منتج التاريخ','',10,'طبق','available','2026-03-05T21:30:00Z')",
      [productId, producerId],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.products WHERE id=$1", [productId]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      producerId,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [userId]);
    await pool.end();
  });

  test("the product page shows when it was added, in Riyadh time", async ({
    page,
  }) => {
    await page.goto(`/products/${productId}`);
    const added = page.locator("p", { hasText: "أُضيف في" });
    await expect(added).toContainText("6 مارس 2026");
    await expect(added).toContainText("12:30");
    await expect(added.locator("time")).toHaveAttribute(
      "datetime",
      "2026-03-05T21:30:00.000Z",
    );
  });

  test("the family page shows its registration date", async ({ page }) => {
    await page.goto(`/producers/dates-${producerId}`);
    await expect(page.locator(".family-joined")).toHaveText(
      /سُجّلت في الموقع:\s*10 يناير 2026/,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});
