import { expect, test } from "@playwright/test";

/**
 * الشبكة الضعيفة (بلاغ المالك 2026-12-01): انقطاع لحظي عند فتح صفحة لا يُظهر صفحة الانقطاع؛ عامل
 * الخدمة يعيد الطلب مرتين قبلها. والانقطاع الدائم يُظهرها.
 */
test("a brief drop while opening a page is retried instead of showing the offline page", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "desktop", "عامل الخدمة نفسه في الجهازين");
  await page.goto("/");
  await expect
    .poll(
      () => page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
      { timeout: 15000 },
    )
    .toBe(true)
    .catch(async () => {
      await page.reload();
    });
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  let tries = 0;
  await context.route("**/guide", (r) =>
    ++tries <= 2 ? r.abort("connectionreset") : r.continue(),
  );
  await page.goto("/guide");
  await expect(page.getByText("انقطع الاتصال قبل الوصول للموقع")).toHaveCount(
    0,
  );
  await expect(page.locator("main")).toBeVisible();
  expect(tries).toBeGreaterThanOrEqual(3);
  // فُتحت مباشرة، لا بإعادة تحميل من صفحة الانقطاع.
  expect(
    await page.evaluate(
      () =>
        (
          performance.getEntriesByType(
            "navigation",
          )[0] as PerformanceNavigationTiming
        ).type,
    ),
  ).toBe("navigate");
  await context.unroute("**/guide");
  // انقطاع دائم: صفحة «نعيد الاتصال» بعد المحاولات.
  await context.route("**/about", (r) => r.abort("connectionreset"));
  await page.goto("/about");
  await expect(page.locator("#retry")).toBeVisible({ timeout: 15000 });
});
