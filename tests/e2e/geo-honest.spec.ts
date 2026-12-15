import { expect, test } from "@playwright/test";
import { Pool } from "pg";

/**
 * صدق النطاق الجغرافي (خطة التحسين، 2026-12-15): المدن التي فيها أسرة ظاهرة لها منتج معروض تظهر
 * أولًا، والبقية تحت «قريبًا» غير قابلة للاختيار، فلا تبدو التغطية وطنية وهي ليست كذلك.
 */
test("region and city lists show places with real offers first, the rest as «soon»", async ({
  page,
}) => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const active = (
    await pool.query<{ id: string }>(
      `SELECT DISTINCT p.city_id AS id FROM jdatna.producer_profiles p
        WHERE p.status='approved' AND NOT p.review_only AND p.city_id IS NOT NULL
          AND EXISTS(SELECT 1 FROM jdatna.products x WHERE x.producer_id=p.id AND x.visible AND x.deleted_at IS NULL)`,
    )
  ).rows.map((r) => r.id);
  await pool.end();
  await page.goto("/");
  const city = page.getByRole("combobox", { name: "المدينة" }).first();
  const enabled = await city
    .locator("option:not([disabled])")
    .evaluateAll((o) =>
      o.map((x) => (x as HTMLOptionElement).value).filter(Boolean),
    );
  // كل مدينة قابلة للاختيار فيها عرض فعلي، وكل مدينة فيها عرض قابلة للاختيار.
  expect(new Set(enabled)).toEqual(new Set(active));
  const soon = city.locator('optgroup[label="قريبًا"] option');
  if ((await soon.count()) > 0) await expect(soon.first()).toBeDisabled();
});
