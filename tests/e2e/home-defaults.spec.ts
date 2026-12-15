import { expect, test } from "@playwright/test";
const info = () => test.info();
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * قرار المالك 2026-11-26:
 * - كل دخول يبدأ بكل المناطق وكل الأسر، حتى لو سمح الزائر بموقعه أو اختار منطقة في زيارة سابقة.
 * - الاختيار اليدوي يبقى لتلك الزيارة فقط.
 */
/** أسرة ظاهرة بمنتج معروض في مدينة (لقوائم «فيها عرض»)، وتُرجع دالة حذفها. بلا قاعدة: لا شيء. */
async function seedFamily(city: string) {
  if (process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL)
    return async () => {};
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const [user, producer, product] = [randomUUID(), randomUUID(), randomUUID()];
  const phone =
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  await pool.query(
    "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة المنطقة',$2,'producer',now())",
    [user, phone],
  );
  await pool.query(
    "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,pickup) VALUES($1,$2,$3,'أسرة المنطقة',$4,$5,'approved',true)",
    [producer, user, "region-" + producer, city, phone],
  );
  await pool.query(
    "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق المنطقة','',10,'طبق','available')",
    [product, producer],
  );
  return async () => {
    await pool.query("DELETE FROM jdatna.products WHERE id=$1", [product]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      producer,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user]);
    await pool.end();
  };
}

test.describe("every visit starts with all regions", () => {
  test.use({
    geolocation: { latitude: 21.5433, longitude: 39.1728 },
    permissions: ["geolocation"],
  });
  test("location and an old saved region do not narrow the home page", async ({
    page,
    context,
    baseURL,
  }) => {
    // ملف المنطقة القديم (يبقى سنة) من زيارة سابقة: لا يُعتمد.
    await context.addCookies([
      { name: "jdatna_region", value: "riyadh", url: baseURL },
    ]);
    await page.goto("/");
    const picker = page.getByRole("combobox", { name: "منطقة المائدة" });
    await expect(picker).toHaveValue("");
    await expect(picker.locator("option:checked")).toHaveText("كل المناطق");
    // لا تحديد تلقائي من الموقع بعد التحميل.
    await page.waitForTimeout(1500);
    await expect(page).not.toHaveURL(/region=/);
    await expect(picker).toHaveValue("");

    // يختار منطقة فيها عرض (البقية «قريبًا» معطّلة، 2026-12-15): تبقى في الزيارة نفسها.
    // قاعدة الاختبار قد لا تحوي أسرة في أي منطقة وقتها، فتُضاف أسرة بمنتج في مكة ثم تُحذف.
    test.skip(
      process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
      "Choosing a region needs a family there (isolated database)",
    );
    const region = "makkah";
    const seeded = await seedFamily("jeddah");
    try {
      await page.reload();
      await picker.selectOption(region);
      await expect(page).toHaveURL(new RegExp(`region=${region}`));
      await page.goto("/");
      await expect(
        page.getByRole("combobox", { name: "منطقة المائدة" }),
      ).toHaveValue(region);
      // ملف الزيارة بلا مدة: يُمسح بإغلاق المتصفح.
      const cookie = (await context.cookies()).find(
        (c) => c.name === "jdatna_visit_region",
      );
      expect(cookie?.expires).toBe(-1);
    } finally {
      await seeded();
    }
  });
  test("a new visit starts again with all regions", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("combobox", { name: "منطقة المائدة" }),
    ).toHaveValue("");
  });
});

/** أرقام الحركة: أرقام فقط بلا أسماء ولا أسعار، ومطابقة لقاعدة الاختبار. */
test.describe("activity numbers", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database",
  );
  test.describe.configure({ mode: "serial" });
  let pool: Pool | undefined;
  const owner = randomUUID();
  const buyer = randomUUID();
  const family = randomUUID();
  const product = randomUUID();
  const slug = "e2e-activity-" + family;
  const familyName = `أسرة الأرقام ${family.slice(0, 5)}`;
  const productName = `كليجا الأرقام ${family.slice(0, 5)}`;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS name")).rows[0].name,
    ).toMatch(/^jdatna_test_/);
    const ph = () =>
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة',$2,'producer',now()),($3,'عميل',$4,'customer',now())",
      [owner, ph(), buyer, ph()],
    );
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,$4,$5,$6,'approved')",
      [family, owner, slug, familyName, city, ph()],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible,price,image_url) VALUES($1,$2,$3,'وصف','علبة','available',true,45,$4)",
      [product, family, productName, "/food/clay-pot-floating-v2.webp"],
    );
    for (const status of ["accepted", "completed", "declined"])
      await pool.query(
        "INSERT INTO jdatna.order_requests(id,request_key,request_hash,user_id,producer_id,product_id,snapshot,customer_name,phone,quantity,meal,start_date,end_date,status) VALUES($1,$2,'h',$3,$4,$5,'{}','عميل','+966500000000',1,'lunch',current_date,current_date,$6)",
        [randomUUID(), randomUUID(), buyer, family, product, status],
      );
  });
  test.afterAll(async () => {
    await pool?.query(
      "DELETE FROM jdatna.order_requests WHERE producer_id=$1",
      [family],
    );
    await pool?.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
      family,
    ]);
    await pool?.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool?.query("DELETE FROM jdatna.users WHERE id=ANY($1::uuid[])", [
      [owner, buyer],
    ]);
    await pool?.end();
  });

  test("platform statistics and visitor counters are hidden by default", async ({
    page,
  }) => {
    // خطة التحسين (قرار المالك 2026-12-15): تُخفى افتراضيًا وتُظهر من الإدارة («footer.stats»).
    // أعدادها نفسها مختبرة في tests/activity-counts.test.ts.
    for (const path of ["/", "/producers"]) {
      await page.goto(path);
      await expect(page.locator("footer.site-footer")).toBeVisible();
      await expect(
        page.getByRole("region", { name: "إحصائيات المنصة" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("region", { name: "إحصاءات الزوار" }),
      ).toHaveCount(0);
      await expect(page.locator(".site-version")).toHaveCount(0);
    }
  });

  test("the family's card and its product's card show their order numbers", async ({
    page,
  }) => {
    // المقبول والمكتمل فقط (المرفوض لا يُحسب): ٢.
    await page.goto(`/producers/${slug}`);
    // أسرة لم تختر التوصيل: لا تُعرض «التوصيل غير متاح» (قرار المالك 2026-11-27)، والاستلام كما هو.
    await expect(page.getByText("التوصيل غير متاح")).toHaveCount(0);
    await expect(
      page.getByText("الاستلام متاح بالتنسيق المباشر."),
    ).toBeVisible();
    const card = page.locator(".product-card", { hasText: productName });
    // شارة رقم على صورة المنتج (المقبول والمكتمل فقط).
    await expect(card.locator(".order-badge")).toContainText("2");
    await expect(card.locator(".order-badge")).toContainText("طُلب 2 مرة");
    await card.screenshot({
      path: `test-results/product-count-${test.info().project.name}.png`,
    });
    await page.goto(`/producers?q=${encodeURIComponent(familyName)}`);
    const familyCard = page.locator(".producer-card", { hasText: familyName });
    await expect(familyCard.locator(".order-count")).toHaveText("2 طلب منفّذ");
    // عدد منتجاتها المعروضة رقمًا على البطاقة، وبلا شعار لا حروف بدله.
    await expect(familyCard.locator(".product-count-badge")).toHaveText(
      "1 منتج",
    );
    await expect(familyCard.locator(".producer-avatar")).toHaveCount(0);
    await familyCard.screenshot({
      path: `test-results/family-count-${test.info().project.name}.png`,
    });
  });

  test("the newest product is the first plate, and choosing it shows its details in the arch", async ({
    page,
  }) => {
    await page.goto("/");
    if (
      (await page.locator("html").getAttribute("data-template")) !== "classic"
    )
      test.skip();
    const plate = page.getByRole("button", { name: `اعرض ${productName}` });
    await expect(plate).toHaveCount(1);
    await plate.click();
    await expect(plate).toHaveAttribute("aria-pressed", "true");
    const caption = page.locator(".food-showcase-caption");
    await expect(caption).toContainText(productName);
    await expect(caption).toContainText(familyName);
    await expect(caption).toContainText("45");
    await expect(
      caption.getByRole("link", { name: /التفاصيل/ }),
    ).toHaveAttribute("href", `/products/${product}`);
    await expect(plate.locator(".order-badge")).toHaveText("2");
    // الضغط على الصحن المكبّر داخل القوس يفتح تفاصيل المنتج (طلب المالك 2026-11-27).
    await page
      .locator(".food-showcase-main")
      .click({ position: { x: 60, y: 60 } });
    await expect(page).toHaveURL(new RegExp(`/products/${product}$`));
    await page.goBack();
    // ثلاثة صفوف من ثلاثة حول القوس (رسم المالك 2026-11-27)، والأحدث رقم ١ أسفل اليسار.
    // المنتجات الحقيقية فقط (لا صور للموقع معها): العدد من قاعدة الاختبار.
    const withImages = Math.min(
      9,
      (
        await pool!.query(
          `SELECT count(*)::int AS n FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id
            WHERE p.status='approved' AND NOT p.review_only AND x.visible AND x.deleted_at IS NULL
              AND x.image_url IS NOT NULL AND x.image_url<>''`,
        )
      ).rows[0].n as number,
    );
    const ring = page.locator(".food-ring");
    // ٣ يسار، و٣ أعلى، و٣ يمين (٩، طلب المالك 2026-11-28).
    const sizes = [
      Math.min(3, withImages),
      Math.min(3, Math.max(0, withImages - 3)),
      Math.max(0, withImages - 6),
    ];
    for (const [i, side] of ["is-left", "is-top", "is-right"].entries())
      await expect(ring.locator(`.food-ring-line.${side} button`)).toHaveCount(
        sizes[i],
      );
    const left = ring.locator(".food-ring-line.is-left button");
    const first = await left.nth(0).boundingBox();
    if (withImages > 1)
      expect(first!.y).toBeGreaterThan((await left.nth(1).boundingBox())!.y);
    const main = await ring.locator(".food-showcase-main").boundingBox();
    expect(first!.x).toBeLessThan(main!.x);
    await page.locator(".hero").screenshot({
      path: `test-results/hero-plates-${info().project.name}.png`,
    });
  });
});
