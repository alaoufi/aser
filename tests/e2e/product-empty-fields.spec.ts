import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { openProductDetails } from "./product-details";

/**
 * الحقول الفارغة لا تُعرض في صفحة المنتج (قرار المالك 2026-12-15): لا «لم تُذكر…» ولا «استفسر…»،
 * ويظهر ما كتبته الأسرة فقط.
 */
test.describe("product page shows only filled details", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const userId = randomUUID(),
    producerId = randomUUID(),
    bare = randomUUID(),
    full = randomUUID();
  let pool: Pool;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة الحقول',$2,'producer',now())",
      [userId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,pickup) VALUES($1,$2,$3,'أسرة الحقول','riyadh',$4,'approved',true)",
      [producerId, userId, "fields-" + producerId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق بلا تفاصيل','',20,'طبق','available')",
      [bare, producerId],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status,ingredients) VALUES($1,$2,'طبق بمكوناته','وصف الطبق',20,'طبق','available','رز، لحم، بهارات')",
      [full, producerId],
    );
    await pool.query(
      "INSERT INTO jdatna.product_allergens(product_id,name) VALUES($1,'القمح')",
      [full],
    );
  });
  test.afterAll(async () => {
    await pool.query(
      "DELETE FROM jdatna.product_allergens WHERE product_id=$1",
      [full],
    );
    await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
      producerId,
    ]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      producerId,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [userId]);
    await pool.end();
  });

  test("a product with no details shows none of the empty placeholders", async ({
    page,
  }) => {
    await page.goto(`/products/${bare}`);
    await expect(page.locator("h1")).toContainText("طبق بلا تفاصيل");
    await expect(page.getByText("لم تُذكر")).toHaveCount(0);
    await expect(page.getByText("استفسر عن شروط الحفظ")).toHaveCount(0);
    await expect(page.locator(".food-information")).toHaveCount(0);
  });

  test("a product shows only what the family wrote", async ({ page }) => {
    await page.goto(`/products/${full}`);
    await openProductDetails(page);
    const info = page.locator(".food-information");
    await expect(info).toContainText("رز، لحم، بهارات");
    await expect(info).toContainText("القمح");
    await expect(
      info.getByRole("heading", { name: "الحفظ والصلاحية" }),
    ).toHaveCount(0);
    await expect(page.getByText("لم تُذكر")).toHaveCount(0);
  });

  test("order form sits under the price, the rest folds under «تفاصيل», and arrows move between the family's products", async ({
    page,
  }) => {
    await page.goto(`/products/${bare}`);
    // الطلب ظاهر مباشرة، والتفاصيل مطوية حتى الضغط.
    await expect(
      page.getByRole("region", { name: "طلب المنتج" }),
    ).toBeVisible();
    const more = page.locator(".product-more");
    await expect(more).not.toHaveAttribute("open", "");
    await expect(more.locator(".product-facts")).toBeHidden();
    await openProductDetails(page);
    await expect(more.locator(".product-facts")).toBeVisible();
    // منتجان للأسرة: السهمان يذهبان للآخر ويعودان.
    const next = page.getByRole("link", { name: /^المنتج التالي: / });
    const prev = page.getByRole("link", { name: /^المنتج السابق: / });
    await expect(next).toBeVisible();
    await expect(prev).toBeVisible();
    // السابق يمين الصورة والتالي يسارها (اتجاه القراءة العربي).
    const pb = (await prev.boundingBox())!,
      nb = (await next.boundingBox())!;
    expect(pb.x).toBeGreaterThan(nb.x);
    await next.click();
    await expect(page).toHaveURL(new RegExp(`/products/${full}$`));
    await expect(page.locator("h1")).toContainText("طبق بمكوناته");
    await page.getByRole("link", { name: /^المنتج التالي: / }).click();
    await expect(page).toHaveURL(new RegExp(`/products/${bare}$`));
  });
});
