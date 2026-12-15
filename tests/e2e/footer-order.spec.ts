import { expect, test } from "@playwright/test";

// ترتيب التذييل (طلب المالك 2026-12-14): الإحصائيات فوق التذييل لا داخله، ولا فراغ كبير
// بين آخر المحتوى والتذييل على الجوال، وخط فاصل تحت روابط التذييل الثابتة.
test("no big gap before the footer, and a line under its fixed links", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.locator("footer.site-footer");
  // الإحصائيات مخفية افتراضيًا (قرار المالك 2026-12-15)، ولا شيء منها داخل التذييل.
  await expect(page.locator(".site-stats-wrap")).toHaveCount(0);
  await expect(footer.locator(".site-stats, .visit-stats")).toHaveCount(0);
  const mainPad = await page
    .locator("main")
    .evaluate((m) => Number.parseFloat(getComputedStyle(m).paddingBottom));
  expect(mainPad).toBeLessThanOrEqual(24);
  const line = await footer
    .locator(".footer-top")
    .evaluate((e) => getComputedStyle(e).borderBottomWidth);
  expect(line).toBe("1px");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
