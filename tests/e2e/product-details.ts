import { expect, type Page } from "@playwright/test";

/**
 * يفتح «تفاصيل» صفحة المنتج ويتأكد أنها بقيت مفتوحة. في خادم التطوير قد تُعاد الصفحة بعد أول بناء
 * للمسار فتُغلق اللوحة التي فُتحت للتو، فتُعاد الضغطة حتى تثبت مفتوحة (الفحص الكامل 2026-12-24).
 */
export async function openProductDetails(page: Page) {
  const more = page.locator(".product-more");
  await expect(async () => {
    if ((await more.getAttribute("open")) === null)
      await more.locator("> summary").click();
    await expect(more).toHaveAttribute("open", "", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}
