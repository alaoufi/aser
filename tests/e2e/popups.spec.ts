import { expect, test } from "@playwright/test";

/**
 * القوائم المنبثقة (طلب المالك 2026-12-20): تُغلق باختيار عنصر منها، وبالضغط في أي مكان خارجها، وبـ Escape.
 * الأقسام المطوية العادية (مثل «ابحث» في صفحة التصفح) لا تُغلق بالضغط خارجها.
 */
test("share menu closes after choosing, on a tap outside, and with Escape", async ({
  page,
  context,
}) => {
  await context
    .grantPermissions(["clipboard-read", "clipboard-write"])
    .catch(() => {});
  await page.goto("/about");
  const menu = page
    .locator("details.share-menu")
    .filter({ visible: true })
    .first();
  const summary = menu.locator("summary");
  const panel = menu.locator(".share-panel");
  const open = async () => {
    // الضغطة قبل اكتمال التحميل قد تضيع في خادم التطوير.
    await expect(async () => {
      if (!(await menu.evaluate((d) => (d as HTMLDetailsElement).open)))
        await summary.click();
      await expect(panel).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 20_000 });
  };

  // الضغط خارجها.
  await open();
  await page.locator("h1").first().click();
  await expect(panel).toBeHidden();

  // Escape.
  await open();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  // الاختيار منها: «نسخ الرابط» يُغلقها، وتظهر رسالة النسخ أسفل الشاشة.
  await open();
  await panel.getByRole("button", { name: "نسخ الرابط", exact: true }).click();
  await expect(panel).toBeHidden();
  await expect(page.locator(".save-toast")).toContainText(
    /تم نسخ الرابط|انسخ الرابط|اضغط مطولًا/,
  );

  // زر يفتح شيئًا داخلها (رمز QR إن وُجد) لا يُغلقها.
  await open();
  const qr = panel.locator("button[aria-expanded]");
  if (await qr.count()) {
    await qr.first().click();
    await expect(panel).toBeVisible();
  }
});

test("a plain collapsible section is not closed by a tap outside it", async ({
  page,
}) => {
  await page.goto("/browse?by=category");
  const section = page.locator("details.browse-search");
  await expect(section).toHaveCount(1);
  const wasOpen = await section.evaluate((d) => (d as HTMLDetailsElement).open);
  if (!wasOpen) await section.locator("summary").click();
  await expect
    .poll(() => section.evaluate((d) => (d as HTMLDetailsElement).open))
    .toBe(true);
  await page.locator("h1").first().click();
  await page.waitForTimeout(300);
  expect(await section.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(
    true,
  );
});
