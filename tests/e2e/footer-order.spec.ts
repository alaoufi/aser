import { expect, test } from "@playwright/test";

// ترتيب التذييل (طلب المالك 2026-12-14): الإحصائيات فوق التذييل لا داخله، ولا فراغ كبير
// بين آخر المحتوى والتذييل على الجوال، وخط فاصل تحت روابط التذييل الثابتة.
test("stats sit above the footer with no big gap before it", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.locator("footer.site-footer");
  // المربع يظهر إذا في المنصة أسر أو منتجات، والزوار وحدهم إن لم يكن (حسب بيانات الاختبار).
  const stats = page.locator(".site-stats-wrap");
  await expect(stats).toHaveCount(1);
  await expect(footer.locator(".site-stats, .visit-stats")).toHaveCount(0);
  const placed = await stats.evaluate(
    (el) => el.nextElementSibling?.matches("footer.site-footer") ?? false,
  );
  expect(placed).toBe(true);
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
