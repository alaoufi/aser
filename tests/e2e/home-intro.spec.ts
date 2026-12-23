import { expect, test } from "@playwright/test";

// القالب الثالث «الحديث» (طلب المالك 2026-12-23: «لا تعديل التصميم ومحتويات الرئيسية إلا أن يكون قالب
// إضافي»): «مقدمة الرئيسية» تظهر فيه وحده، والكلاسيكي والباب النجدي كما هما.
test("the modern template adds the home intro; classic and najdi stay as they are", async ({
  page,
  context,
  baseURL,
}) => {
  const host = new URL(baseURL ?? "http://127.0.0.1:3000").hostname;
  const as = (value: string) =>
    context.addCookies([
      { name: "jdatna_template", value, domain: host, path: "/" },
    ]);
  for (const t of ["classic", "najdi"]) {
    await as(t);
    await page.goto("/");
    await expect(page.locator(".home-intro")).toHaveCount(0);
  }
  await as("modern");
  await page.goto("/");
  const intro = page.getByRole("region", { name: /أكلات بيتية من أسر/ });
  await expect(intro).toBeVisible();
  await expect(intro.getByRole("listitem")).toContainText([
    "اختر أسرة أو طبقًا",
    "أرسل طلبك أو راسل الأسرة",
    "اتفقا على الاستلام والدفع مباشرة",
  ]);
  await expect(
    intro.getByRole("link", { name: "تصفح الأكلات" }),
  ).toHaveAttribute("href", "/browse");
  await expect(intro.getByRole("link", { name: "سجّل أسرتك" })).toHaveAttribute(
    "href",
    "/register",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({
    path: `/tmp/claude-0/s/075405664800/scratchpad/intro-${test.info().project.name}.png`,
  });
});

// قالب «البوابة والمائدة» (طلب المالك 2026-12-23): الشكل القديم يختاره العضو والأسرة.
test("the gate-and-table template shows the old home top, without the intro", async ({
  page,
  context,
  baseURL,
}) => {
  const host = new URL(baseURL ?? "http://127.0.0.1:3000").hostname;
  await context.addCookies([
    { name: "jdatna_template", value: "gate", domain: host, path: "/" },
  ]);
  await page.goto("/");
  await expect(page.locator(".hero-gate")).toBeVisible();
  await expect(page.locator(".home-intro")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-template", "gate");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
});
