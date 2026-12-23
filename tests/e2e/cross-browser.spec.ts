import { test, expect } from "@playwright/test";

/**
 * عمل الموقع في كل المتصفحات (طلب المالك 2026-12-18): المسارات الأساسية في Safari (WebKit) وFirefox
 * وكروم: الرئيسية والبحث والدليل والدخول وصفحة المعلومات، بلا أخطاء JavaScript ولا تمرير أفقي.
 * يعمل في CI على مشروعي «safari» و«firefox» إضافة إلى «desktop» و«mobile».
 */
const pages = ["/", "/guide", "/about", "/login", "/akalat", "/recipes"];

for (const path of pages)
  test(`${path} opens cleanly, right to left, without errors or sideways scroll`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.ok()).toBe(true);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", /^ar/);
    await expect(
      page.getByRole("heading", { level: 1 }).first(),
    ).toBeAttached();
    await expect(page.getByRole("banner")).toBeVisible();
    // الخط العربي مُحمَّل (لا خط بديل).
    await expect
      .poll(() => page.evaluate(() => document.fonts.status))
      .toBe("loaded");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });

test("the site search answers as you type", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("searchbox").first();
  // بلا زر (2026-12-23): الكتابة تحصر الأسر في الرئيسية نفسها، وEnter يطبّق فورًا.
  await box.fill("جريش");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/\?q=%D8%AC%D8%B1%D9%8A%D8%B4|\/\?q=جريش/);
  await expect(box).toHaveValue("جريش");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the login form takes Arabic digits in the phone field", async ({
  page,
}) => {
  await page.goto("/login");
  const phone = page.getByLabel(/رقم الجوال/).first();
  await phone.fill("٠٥٠٠٠٠٠٠٠٠");
  await expect(phone).toHaveValue(/0500000000|٠٥٠٠٠٠٠٠٠٠/);
});
