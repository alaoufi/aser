import { test, expect } from "@playwright/test";

/** السطر الصغير تحت «أكلات جدتنا» يظهر في الجوالات الضيقة أيضًا (طلب المالك 2026-12-13). */
for (const w of [320, 360, 380]) {
  test(`the brand tagline shows at ${w}px without horizontal scroll`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w, height: 700 });
    await page.goto("/");
    await expect(page.locator(".site-header .brand small")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
