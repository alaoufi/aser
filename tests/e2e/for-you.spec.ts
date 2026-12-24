import { test, expect } from "@playwright/test";

const product = (id: string, name: string) => ({
  id,
  producerId: "f1",
  producerName: "أسرة الجريش",
  producerSlug: "family-1",
  cityName: "الرياض",
  name,
  description: "وصف",
  price: 40,
  unit: "meal",
  status: "available",
  imageUrl: null,
  categoryIds: [],
  allergens: [],
  delivery: true,
  pickup: true,
});

// مقترح لك: يظهر للعضو المسجّل فقط، ولكل طبق سبب ظاهر.
test("signed-in members see suggestions with their reasons on the home page", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "u1",
          name: "عميل",
          phone: "+966500000071",
          role: "customer",
        },
        registrationOpen: true,
      },
    }),
  );
  let asked = "";
  await page.route("**/api/recommendations**", (r) => {
    asked = r.request().url();
    return r.fulfill({
      json: {
        personal: true,
        items: [
          {
            product: product("p1", "جريش بالسمن"),
            reason: "لأنك تحب أكلات نجدية",
          },
          { product: product("p2", "مرقوق"), reason: "من أسرة تعاملت معها" },
        ],
      },
    });
  });
  await page.goto("/?region=riyadh");
  const section = page.getByRole("region", { name: "مقترح لك" });
  await expect(section).toBeVisible();
  await expect(section).toContainText("حسب طلباتك وتقييماتك وما تصفحته");
  await expect(section).toContainText("لأنك تحب أكلات نجدية");
  await expect(section).toContainText("جريش بالسمن");
  await expect(section).toContainText("من أسرة تعاملت معها");
  expect(asked).toContain("region=riyadh");
});

test("visitors without an account do not get the personal section", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: null, registrationOpen: true } }),
  );
  let called = false;
  await page.route("**/api/recommendations**", (r) => {
    called = true;
    return r.fulfill({ json: { items: [], personal: false } });
  });
  await page.goto("/");
  await expect(page.locator("footer")).toBeVisible();
  await expect(page.getByRole("region", { name: "مقترح لك" })).toHaveCount(0);
  expect(called).toBe(false);
});

// طلب منطقتك في لوحة الأسرة: الأكثر طلبًا، والفرص، وما يطلبه عملاؤها.
test("families see their region demand in the dashboard", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("jdatna:family-welcome", "1");
    } catch {}
  });
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "f",
          name: "أسرة",
          phone: "+966500000072",
          role: "producer",
          familyName: "أسرة الجريش",
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/producer/insights", (r) =>
    r.fulfill({
      json: {
        insights: {
          regionName: "منطقة الرياض",
          popular: [{ category: "أكلات نجدية", orders: 12 }],
          opportunities: [{ category: "حلويات", orders: 7, families: 0 }],
          alsoBought: [{ category: "مخبوزات", customers: 4 }],
        },
      },
    }),
  );
  await page.goto("/dashboard");
  const card = page.getByRole("region", { name: /طلب منطقتك/ });
  await expect(card).toContainText("منطقة الرياض");
  await expect(card).toContainText("أكلات نجدية: 12 طلب");
  await expect(card).toContainText("لا تقدّمه أسرة في منطقتك");
  await expect(card).toContainText("مخبوزات: 4 من عملائك");
});

// ملاحظة المالك 2026-11-29: «مقترح لك» فوق المنتجات مباشرة، فلا يكرر ما يظهر تحته.
test("suggestions skip the dishes already shown right below them", async ({
  page,
}) => {
  // يضيف طبقًا في قاعدة الاختبار المعزولة؛ يُتخطى في مهمة المتصفح التي بلا قاعدة، كاختبارات القاعدة الأخرى.
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database",
  );
  const { Pool } = await import("pg");
  const { randomUUID } = await import("node:crypto");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  expect(
    (await pool.query("SELECT current_database() AS n")).rows[0].n,
  ).toMatch(/^jdatna_test_/);
  const owner = randomUUID(),
    family = randomUUID(),
    dish = randomUUID();
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  const city = (
    await pool.query(
      "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
    )
  ).rows[0].id;
  try {
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة','" +
        phone() +
        "','producer',now())",
      [owner],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة التكرار',$4,$5,'approved')",
      [family, owner, "dup-" + family, city, phone()],
    );
    // يظهر تحت «مقترح لك» حين تُختار أسرته من قائمة الرئيسية.
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,visible,price,created_at) VALUES($1,$2,'عريكة التكرار','وصف','طبق','available',true,30,now()+interval '1 day')",
      [dish, family],
    );
    await page.route("**/api/session", (r) =>
      r.fulfill({
        json: {
          user: {
            id: "u1",
            name: "عميل",
            phone: "+966500000071",
            role: "customer",
          },
          registrationOpen: true,
        },
      }),
    );
    await page.route("**/api/recommendations**", (r) =>
      r.fulfill({
        json: {
          personal: true,
          items: [
            { product: product(dish, "عريكة التكرار"), reason: "لأنك تحب" },
            { product: product("p1", "جريش بالسمن"), reason: "لأنك تحب" },
          ],
        },
      }),
    );
    // منذ 9.18.8.4 لا تُعرض المنتجات في الرئيسية إلا منتجات الأسرة المختارة من قائمتها.
    await page.goto(`/?family=dup-${family}`);
    const below = page.locator("#family-products");
    await expect(below).toContainText("عريكة التكرار");
    const section = page.getByRole("region", { name: "مقترح لك" });
    await expect(section).toContainText("جريش بالسمن");
    await expect(section).not.toContainText("عريكة التكرار");
  } finally {
    await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [owner]);
    await pool.end();
  }
});
