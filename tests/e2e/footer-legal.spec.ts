import { expect, test } from "@playwright/test";

/**
 * سطر السجل التجاري في ذيل كل الصفحات (موافقة المالك 2026-12-13)، لتوثيق النشاط في Meta.
 * نصه من «نصوص الموقع»، وتفعيله من «الإعدادات ← عام» (مفعّل افتراضيًا).
 */
for (const path of ["/", "/about", "/browse", "/guide"]) {
  test(`the commercial registration line shows in the footer of ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    const line = page.locator(".site-footer .footer-legal");
    await expect(line).toHaveText(
      "أكلات جدتنا — مكتب أوتاد سدير، س.ت 7053315060",
    );
    await expect(line).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
