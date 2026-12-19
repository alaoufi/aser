import { expect, test } from "@playwright/test";

/**
 * سطر الحقوق والزخرفة أسفل الموقع من «نصوص الموقع» (ملاحظة المالك 2026-12-19: «غير موجودة في نصوص الموقع»).
 * القيمة الأصلية تظهر كما كانت، والسنة الحالية تملأ {year}.
 */
test("the footer copyright line and mark come from the site texts", async ({
  page,
}) => {
  await page.goto("/about");
  const bottom = page.locator(".footer-bottom");
  await expect(bottom).toContainText(
    `© ${new Date().getFullYear()} أكلات جدتنا`,
  );
  await expect(bottom).not.toContainText("{year}");
  await expect(bottom).not.toContainText("{brand}");
  await expect(
    bottom.locator('[aria-hidden="true"]', { hasText: "✧" }),
  ).toHaveCount(1);
});
