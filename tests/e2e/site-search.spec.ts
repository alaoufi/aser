import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * البحث العام (طلب المالك 2026-12-12): كلمة واحدة تجد الأسر والمنتجات والمدن والمناطق والأقسام،
 * والمنطقة والمدينة والقسم تضيّقها. على منتج وأسرة معزولين في قاعدة الاختبار.
 */
test.describe("site search over an isolated family and product", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const tag = randomUUID().slice(0, 6);
  const userId = randomUUID(),
    producerId = randomUUID(),
    productId = randomUUID();
  const family = `مطبخ البحث ${tag}`;
  const dish = `مرقوق البحث ${tag}`;
  let pool: Pool;
  let city: { id: string; name: string; region_id: string; region: string };
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (
        (await pool.query("SELECT current_database() AS n")).rows[0].n as string
      ).startsWith("jdatna_test_"),
    ).toBe(true);
    city = (
      await pool.query(
        "SELECT c.id,c.name,c.region_id,r.name AS region FROM jdatna.cities c JOIN jdatna.regions r ON r.id=c.region_id WHERE c.id !~ '^[0-9a-f]{8}-' ORDER BY c.id LIMIT 1",
      )
    ).rows[0];
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'بحث',$2,'producer',now())",
      [userId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
      [producerId, userId, "search-" + producerId, family, city.id, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,$3,'منتج معزول لاختبار البحث',20,'طبق','available')",
      [productId, producerId, dish],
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

  test("one word finds the family and its product; region and city narrow the results", async ({
    page,
  }) => {
    // الرئيسية (طلب المالك 2026-12-23): بلا عدسة، والكتابة تحصر الأسر تحتها مباشرة دون مغادرة الصفحة.
    await page.goto("/");
    const home = page.getByRole("search", { name: "البحث في الموقع" });
    await expect(home.getByRole("button")).toHaveCount(0);
    await home.getByRole("searchbox").fill(family);
    await expect(page).toHaveURL(new RegExp(`/\\?q=`));
    await expect(
      page.getByRole("link", { name: new RegExp(family) }).first(),
    ).toBeVisible();
    await expect(home.getByRole("searchbox")).toBeFocused();
    // صفحة البحث: النتائج مع الكتابة كذلك.
    await page.goto("/search");
    const search = page.getByRole("search", { name: "البحث في الموقع" });
    await expect(search.getByRole("button")).toHaveCount(0);
    await search.getByRole("searchbox").fill(`البحث ${tag}`);
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(
      page.getByRole("heading", { name: /الأسر المنتجة/ }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: /الأسر المنتجة/ })
        .getByRole("link", { name: new RegExp(family) }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();

    // مدينة الأسرة ومنطقتها: تبقى النتائج.
    await page.goto(
      `/search?q=${encodeURIComponent(dish)}&region=${city.region_id}&city=${city.id}`,
    );
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();
    await expect(page.getByRole("combobox", { name: "المدينة" })).toHaveValue(
      city.id,
    );
    // منطقة أخرى: لا نتائج.
    const other = (
      await pool.query(
        "SELECT id FROM jdatna.regions WHERE id<>$1 ORDER BY id LIMIT 1",
        [city.region_id],
      )
    ).rows[0].id;
    await page.goto(`/search?q=${encodeURIComponent(dish)}&region=${other}`);
    await expect(page.getByRole("status")).toContainText("لا توجد نتائج");
  });

  test("results follow every letter, and clearing the word shows all families again", async ({
    page,
  }) => {
    // طلب المالك 2026-12-18: «كل ما كتب حرف تتغير النتيجة، وحذف كلمة البحث يرجع لجميع الأسر».
    await page.goto("/search");
    const families = page.getByRole("region", { name: /الأسر المنتجة/ });
    await expect(
      page.getByRole("heading", { name: /^كل الأسر المنتجة \(\d+\)$/ }),
    ).toBeVisible();
    await expect(
      families.getByRole("link", { name: new RegExp(family) }),
    ).toBeVisible();
    const box = page.getByRole("searchbox");
    await box.pressSequentially(`مرقوق البحث ${tag}`, { delay: 40 });
    // بلا ضغط «ابحث»: الرابط والنتائج تتحدث وحدها.
    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /^المنتجات \(1\)$/ }),
    ).toBeVisible();
    // حرف خاطئ يغيّر النتيجة فورًا، وحذفه يعيدها.
    await box.press("End");
    await box.pressSequentially("ظظ", { delay: 40 });
    await expect(page.getByRole("status")).toContainText("لا توجد نتائج");
    await box.press("Backspace");
    await box.press("Backspace");
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();
    // مسح الكلمة كلها: كل الأسر من جديد.
    await box.fill("");
    await expect(page).toHaveURL(/\/search$/);
    await expect(
      page.getByRole("heading", { name: /^كل الأسر المنتجة \(\d+\)$/ }),
    ).toBeVisible();
    // المتشابهات: «مرقوق» بهمزة أو بلا، وتاء مربوطة أو هاء (طلب المالك 2026-12-18).
    await box.fill(`مرقوقه البحث ${tag}`);
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/search-live-${test.info().project.name}.png`,
    });
  });

  test("a city name finds the city as a link to browse it", async ({
    page,
  }) => {
    await page.goto(`/search?q=${encodeURIComponent(city.name)}`);
    const places = page.getByRole("region", { name: "المدن والمناطق" });
    await expect(
      places.getByRole("link", { name: new RegExp(city.name) }).first(),
    ).toHaveAttribute("href", new RegExp(`city=${city.id}`));
  });

  test("a region or city name lists all its families and products, not only text matches", async ({
    page,
  }) => {
    // ملاحظة المالك 2026-12-13: «كتبت القصيم… ظهر منتج واحد» والموجود أكثر.
    for (const name of [city.region.replace(/^منطقة\s+/, ""), city.name]) {
      await page.goto(`/search?q=${encodeURIComponent(name)}`);
      await expect(
        page
          .getByRole("region", { name: /الأسر المنتجة/ })
          .getByRole("link", { name: new RegExp(family) }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: new RegExp(dish) }).first(),
      ).toBeVisible();
    }
  });

  test("choosing a region lists only its cities", async ({ page }) => {
    await page.goto("/search");
    const region = page.getByRole("combobox", { name: "المنطقة" });
    await region.selectOption(city.region_id);
    const options = await page
      .getByRole("combobox", { name: "المدينة" })
      .locator("option")
      .evaluateAll((o) =>
        o.map((x) => (x as HTMLOptionElement).value).filter(Boolean),
      );
    const expected = (
      await pool.query("SELECT id FROM jdatna.cities WHERE region_id=$1", [
        city.region_id,
      ])
    ).rows.map((r) => r.id);
    expect(options.sort()).toEqual(expected.sort());
  });

  // «أي مكان فيه بحث نفس الإجراء» (طلب المالك 2026-12-23): بلا زر، والكتابة والقوائم تطبّق مباشرة.
  test("the families list and browse filter while typing, with no search button", async ({
    page,
  }) => {
    await page.goto("/producers");
    const families = page.getByRole("search");
    await expect(families.getByRole("button")).toHaveCount(0);
    await families.getByRole("searchbox").fill(family);
    await expect(page).toHaveURL(/\/producers\?q=/);
    await expect(
      page.getByRole("link", { name: new RegExp(family) }).first(),
    ).toBeVisible();
    await expect(families.getByRole("searchbox")).toBeFocused();

    await page.goto("/browse");
    // خانة البحث في «تصفح» داخل لوحة مطوية تُفتح بعنوانها.
    const panel = page.locator("details.browse-search");
    if (!(await panel.evaluate((d) => (d as HTMLDetailsElement).open)))
      await panel.locator("summary").click();
    const browse = page.getByRole("search");
    await expect(browse.getByRole("button")).toHaveCount(0);
    await browse.getByRole("searchbox").fill(dish);
    await expect(page).toHaveURL(/\/browse\?q=/);
    await expect(
      page.getByRole("link", { name: new RegExp(dish) }).first(),
    ).toBeVisible();
    // القائمة تطبّق فور الاختيار، والكلمة باقية واللوحة مفتوحة.
    await browse
      .getByRole("combobox", { name: /المنطقة|كل المناطق/ })
      .first()
      .selectOption(city.region_id);
    await expect(page).toHaveURL(new RegExp(`region=${city.region_id}`));
    await expect(page).toHaveURL(/q=/);
    await expect(browse.getByRole("searchbox")).toHaveValue(dish);
  });
});
