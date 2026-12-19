import { expect, type Locator, type Page } from "@playwright/test";

/**
 * مربع التأكيد بتصميم الموقع (ConfirmHost) بدل نافذة المتصفح (طلب المالك 2026-12-19).
 * answerConfirm بعد الضغط: يتحقق من ظهوره ونصه، ثم «نعم» أو «تراجع».
 */
export async function answerConfirm(
  page: Page,
  { yes = true, text }: { yes?: boolean; text?: string | RegExp } = {},
) {
  const box = page.locator(".confirm-dialog[open]");
  await expect(box).toBeVisible();
  if (text) await expect(box).toContainText(text);
  await box.getByRole("button", { name: yes ? /^نعم/ : "تراجع" }).click();
  await expect(box).toBeHidden();
}

/** يوافق تلقائيًا على كل تأكيد يظهر في الصفحة (بديل page.on("dialog", accept)). */
export async function autoConfirm(page: Page) {
  await page.addLocatorHandler(page.locator(".confirm-dialog[open]"), (box) =>
    box.getByRole("button", { name: /^نعم/ }).click(),
  );
}

/**
 * يضغط الزر حتى يظهر مربع التأكيد: الضغطة قبل اكتمال تحميل الصفحة لا تصل (خادم التطوير أبطأ)، ثم يجيب.
 */
export async function clickAndConfirm(
  page: Page,
  button: Locator,
  options: { yes?: boolean; text?: string | RegExp } = {},
) {
  const box = page.locator(".confirm-dialog[open]");
  await expect(async () => {
    if (!(await box.isVisible())) await button.click();
    await expect(box).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  await answerConfirm(page, options);
}
