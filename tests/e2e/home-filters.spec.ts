import { expect, test } from "@playwright/test";
import { Pool } from "pg";

/**
 * دقة فلاتر الرئيسية (ملاحظة المالك 2026-12-13: «الاسرة بالقصيم الرس وتظهر في كل المناطق»):
 * المنطقة والمدينة والقسم بجانب البحث تحصر مربعات الأسر وقائمتها كما في قاعدة الاختبار، ومن يشحن
 * لكل المملكة من خارج الاختيار يظهر تحت عنوانه المستقل فقط. ولا مربعات أقسام مكررة.
 */
type Family = {
  slug: string;
  city: string;
  region: string;
  kingdom: boolean;
  categories: string[];
};

async function families(): Promise<Family[]> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    return (
      await pool.query(
        `SELECT p.slug,p.city_id AS city,c.region_id AS region,
           (p.delivery_scope='kingdom' OR EXISTS(SELECT 1 FROM jdatna.products k WHERE k.producer_id=p.id AND k.visible
             AND k.deleted_at IS NULL AND k.delivery_scope='kingdom' AND k.status<>'unavailable')) AS kingdom,
           ARRAY(SELECT category_id FROM jdatna.producer_categories WHERE producer_id=p.id) AS categories
         FROM jdatna.producer_profiles p JOIN jdatna.cities c ON c.id=p.city_id
         WHERE p.status='approved' AND NOT p.review_only`,
      )
    ).rows;
  } finally {
    await pool.end();
  }
}

const slugs = async (page: import("@playwright/test").Page, selector: string) =>
  (
    await page
      .locator(`${selector} a[href^="/producers/"]`)
      .evaluateAll((els) =>
        els.map((e) =>
          (e.getAttribute("href") ?? "").replace("/producers/", ""),
        ),
      )
  ).sort();

test.beforeEach(() => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "يحتاج قاعدة الاختبار",
  );
});

test("region, city and category on the home page match the database", async ({
  page,
}) => {
  const all = await families();
  await page.goto("/");
  await expect(page.locator(".category-tile")).toHaveCount(0);
  const select = page.getByRole("combobox", { name: "منطقة المائدة والبحث" });
  const regions = await select
    .locator("option")
    .evaluateAll((o) =>
      o.map((x) => (x as HTMLOptionElement).value).filter(Boolean),
    );
  // منطقة فيها أسرة، ومنطقة بلا أسر.
  const withFamily = all[0]?.region;
  const empty = regions.find((r) => !all.some((f) => f.region === r));
  for (const region of [withFamily, empty].filter(Boolean) as string[]) {
    await page.goto(`/?region=${region}`);
    const local = all.filter((f) => f.region === region).map((f) => f.slug);
    const shipping = all
      .filter((f) => f.region !== region && f.kingdom)
      .map((f) => f.slug);
    const section = page.locator(".home-producers");
    // مربعات الاختيار: أسر المنطقة فقط.
    const grids = section.locator(".producer-grid");
    if (local.length) {
      expect(await slugs(page, ".home-producers .family-local")).toEqual(
        local.sort().slice(0, 12),
      );
    } else {
      await expect(
        section.getByText("لا توجد أسرة منتجة في اختيارك حتى الآن."),
      ).toBeVisible();
    }
    if (shipping.length) {
      await expect(
        section.getByRole("heading", {
          name: "أسر من خارج اختيارك تشحن لكل المملكة",
        }),
      ).toBeVisible();
    } else {
      await expect(grids).toHaveCount(local.length ? 1 : 0);
    }
    // القائمة: أسر المنطقة ومن يشحن للمملكة، لا غير.
    if (await page.locator(".family-menu-toggle").count())
      await page.locator(".family-menu-toggle").click();
    const listed = (
      await page
        .locator("#home-family-menu a")
        .evaluateAll((o) =>
          o.map((x) =>
            decodeURIComponent(
              (x.getAttribute("href") ?? "").replace("/producers/", ""),
            ),
          ),
        )
    ).sort();
    expect(listed).toEqual([...local, ...shipping].sort());
  }
  // المدينة: أسر المدينة فقط.
  if (all[0]) {
    await page.goto(`/?region=${all[0].region}&city=${all[0].city}`);
    const inCity = all.filter((f) => f.city === all[0].city).map((f) => f.slug);
    expect(await slugs(page, ".home-producers .family-local")).toEqual(
      inCity.sort().slice(0, 12),
    );
  }
  // قسم لا أسرة فيه: لا مربعات.
  const cats = await page
    .getByRole("combobox", { name: "القسم" })
    .locator("option")
    .evaluateAll((o) =>
      o.map((x) => (x as HTMLOptionElement).value).filter(Boolean),
    );
  const noFamilyCat = cats.find(
    (c) => !all.some((f) => f.categories.includes(c)),
  );
  if (noFamilyCat) {
    await page.goto(`/?category=${noFamilyCat}`);
    await expect(
      page.getByText("لا توجد أسرة منتجة في اختيارك حتى الآن."),
    ).toBeVisible();
  }
});

test("changing the city updates the families without a second reload", async ({
  page,
}) => {
  const all = await families();
  test.skip(!all.length, "لا أسر في القاعدة");
  await page.goto(`/?region=${all[0].region}`);
  let documents = 0;
  page.on("request", (r) => {
    if (r.resourceType() === "document") documents++;
  });
  await page
    .getByRole("combobox", { name: "المدينة" })
    .selectOption(all[0].city);
  await expect(page).toHaveURL(new RegExp(`city=${all[0].city}`));
  await expect(page.locator(".home-producers")).toBeVisible();
  expect(documents).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
