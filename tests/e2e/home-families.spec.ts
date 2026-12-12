import { expect, test } from "@playwright/test";
import { Pool } from "pg";

/**
 * الأسر المنتجة هي الأساس في الرئيسية (طلب المالك 2026-12-13): حتى ١٢ مربعًا، وتحتها قائمة
 * بالاسم والمنتجات والمنطقة والمدينة تطابق قاعدة الاختبار.
 */
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1366, height: 900 },
]) {
  test(`family squares and the families list match the database (${viewport.width}px)`, async ({
    page,
  }) => {
    test.skip(
      process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
      "يحتاج قاعدة الاختبار",
    );
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const families = (
        await pool.query(
          `SELECT p.slug,c.name AS city,r.name AS region,
             ARRAY(SELECT x.name FROM jdatna.products x WHERE x.producer_id=p.id AND x.visible AND x.deleted_at IS NULL) AS products
           FROM jdatna.producer_profiles p JOIN jdatna.cities c ON c.id=p.city_id
           JOIN jdatna.regions r ON r.id=c.region_id
           WHERE p.status='approved' AND NOT p.review_only`,
        )
      ).rows as {
        slug: string;
        city: string;
        region: string;
        products: string[];
      }[];
      await page.setViewportSize(viewport);
      await page.goto("/");
      const cards = page.locator(
        ".home-producers .producer-grid .producer-card",
      );
      const rows = page.locator(".family-list tbody tr");
      if (!families.length) {
        await expect(rows).toHaveCount(0);
        return;
      }
      expect(await cards.count()).toBeLessThanOrEqual(12);
      expect(await cards.count()).toBe(Math.min(12, await rows.count()));
      for (const row of await rows.all()) {
        const href = await row.locator("th a").getAttribute("href");
        const f = families.find((x) => href === `/producers/${x.slug}`);
        expect(f, `أسرة في القائمة غير معتمدة: ${href}`).toBeTruthy();
        if (!f) continue;
        await expect(row.locator("td").nth(1)).toHaveText(f.region);
        await expect(row.locator("td").nth(2)).toHaveText(f.city);
        const shown = (await row.locator("td").first().innerText())
          .replace(/\s*و\d+ غيرها$/, "")
          .split("، ")
          .filter((n) => n !== "—");
        for (const n of shown) expect(f.products).toContain(n);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    } finally {
      await pool.end();
    }
  });
}
