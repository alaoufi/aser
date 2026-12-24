import { test, expect, type Page } from "@playwright/test";

async function as(page: Page, role: string) {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "w1", name: "أم سعد", phone: "+966500000020", role },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/producer/status", (r) =>
    r.fulfill({ json: { state: null } }),
  );
  await page.route("**/api/producer/orders**", (r) =>
    r.fulfill({ json: { orders: [], alerts: [], pending: 0 } }),
  );
}

test("families are welcomed on every visit with shortcuts for today", async ({
  page,
  context,
}) => {
  await as(page, "producer");
  await page.goto("/");
  const welcome = page.getByRole("dialog", { name: "مرحبا بك جيت ومعك الخير" });
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText("وش جبت معك اليوم؟");
  const links = welcome.getByRole("navigation", { name: "اختصارات الأسرة" });
  await expect(
    links.getByRole("link", { name: /إضافة منتجاتك/ }),
  ).toHaveAttribute("href", "/dashboard/products");
  await expect(
    links.getByRole("link", { name: /مكتبة الصور/ }),
  ).toHaveAttribute("href", "/dashboard/library");
  await expect(links.getByRole("link", { name: /الأقسام/ })).toHaveAttribute(
    "href",
    "/dashboard#family-categories",
  );
  await welcome.getByRole("button", { name: "إغلاق الترحيب" }).click();
  await expect(welcome).toHaveCount(0);
  // داخل الزيارة نفسها لا يتكرر مع التنقل.
  await page.goto("/about");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // زيارة جديدة (تبويب جديد) حتى مع بقاء الدخول: يرحّب من جديد.
  const again = await context.newPage();
  await as(again, "producer");
  await again.goto("/");
  await expect(
    again.getByRole("dialog", { name: "مرحبا بك جيت ومعك الخير" }),
  ).toBeVisible();
  await again.keyboard.press("Escape");
  await expect(again.getByRole("dialog")).toHaveCount(0);
});

test("the welcome closes by itself after a few seconds, unless the family touches it", async ({
  page,
  context,
}) => {
  await as(page, "producer");
  await page.goto("/");
  const welcome = page.getByRole("dialog", { name: "مرحبا بك جيت ومعك الخير" });
  await expect(welcome).toBeVisible();
  // يختفي وحده بعد ثوانٍ (بلاغ المالك 2026-12-24).
  await expect(welcome).toHaveCount(0, { timeout: 10_000 });
  // من لمسه ليختار منه يبقى له حتى يغلقه.
  const again = await context.newPage();
  await as(again, "producer");
  await again.goto("/");
  const kept = again.getByRole("dialog", { name: "مرحبا بك جيت ومعك الخير" });
  await expect(kept).toBeVisible();
  await kept.getByRole("heading", { name: "مرحبا بك جيت ومعك الخير" }).click();
  await again.waitForTimeout(7_000);
  await expect(kept).toBeVisible();
});

test("the welcome shortcut opens the chosen family page", async ({ page }) => {
  await as(page, "producer");
  await page.route("**/api/producer/library", (r) =>
    r.fulfill({ json: { photos: [] } }),
  );
  await page.route("**/api/producer/profile", (r) =>
    r.fulfill({ json: { profile: null, categories: [], cities: [] } }),
  );
  await page.goto("/");
  await page
    .getByRole("dialog")
    .getByRole("link", { name: /مكتبة الصور/ })
    .click();
  await expect(page).toHaveURL(/\/dashboard\/library$/);
  await expect(
    page.getByRole("heading", { name: "مكتبة الصور" }),
  ).toBeVisible();
});

test("customers are not shown the family welcome", async ({ page }) => {
  await as(page, "customer");
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "مائدة اليوم" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// بلاغ المالك 2026-12-23: الدخول من رابط مكتبة الطبخات أظهر الترحيب فوقها مزاحًا عن الشاشة.
test("a family opening a shared link sees the page, and is welcomed on the home page", async ({
  page,
}) => {
  await as(page, "producer");
  await page.goto("/recipes");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/");
  const welcome = page.getByRole("dialog", { name: "مرحبا بك جيت ومعك الخير" });
  await expect(welcome).toBeVisible();
  // البطاقة داخل الشاشة بهامش من الجانبين، ولا تمرير أفقي.
  const box = (await welcome.boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(box.x).toBeGreaterThanOrEqual(8);
  expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: `/tmp/claude-0/s/075405664800/scratchpad/welcome-after-${test.info().project.name}.png`,
  });
});
