import { expect, test } from "@playwright/test";
import { Pool } from "pg";

/**
 * الأقسام في الرئيسية (طلب المالك 2026-11-29): شكل القوس برسم القسم، وعليه عدد الأسر المنتجة والمنتجات.
 * الأعداد تطابق قاعدة الاختبار: المنتجات القابلة للطلب لأسر معتمدة في القسم وفروعه، بلا تكرار.
 */
test("each category shows its families and products, matching the database", async ({
  page,
}) => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "يحتاج قاعدة الاختبار",
  );
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const rows = (
      await pool.query(
        `SELECT COALESCE(c.parent_id,c.id) AS id,
                count(DISTINCT x.producer_id)::int AS families,count(DISTINCT x.id)::int AS products
         FROM jdatna.product_categories pc
         JOIN jdatna.categories c ON c.id=pc.category_id AND NOT c.hidden
         JOIN jdatna.products x ON x.id=pc.product_id AND x.visible AND x.deleted_at IS NULL AND x.status<>'unavailable'
         JOIN jdatna.producer_profiles p ON p.id=x.producer_id AND p.status='approved' AND NOT p.review_only
         WHERE EXISTS(SELECT 1 FROM jdatna.producer_categories f
           JOIN jdatna.producer_profiles fp ON fp.id=f.producer_id AND fp.status='approved' AND NOT fp.review_only
           WHERE f.category_id=pc.category_id)
         GROUP BY 1`,
      )
    ).rows as { id: string; families: number; products: number }[];
    await page.goto("/");
    const tiles = page.locator(".category-tile");
    if (!rows.length) {
      await expect(tiles).toHaveCount(0);
      return;
    }
    await expect(tiles.first()).toBeVisible();
    for (const r of rows) {
      const tile = page.locator(
        `.category-tile[href="/browse?category=${encodeURIComponent(r.id)}"]`,
      );
      if (!(await tile.count())) continue; // قسم فرعي ظاهر تحت أصله.
      await expect(tile.locator("svg")).toHaveCount(1);
      await expect(tile.locator(".category-counts")).toContainText(
        `${r.families} أسرة منتجة`,
      );
      await expect(tile.locator(".category-counts")).toContainText(
        `${r.products} منتج`,
      );
    }
    // البطاقة لا تخرج عن الشاشة على الجوال.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    await pool.end();
  }
});
