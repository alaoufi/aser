import { expect, test } from "@playwright/test";

/**
 * قرار المالك 2026-11-29: الأرقام في كل الموقع والإدارة لاتينية (123) لا هندية (١٢٣).
 * النص الظاهر في الصفحات العامة لا يحوي ٠-٩ ولا ۰-۹.
 */
const pages = [
  "/",
  "/browse",
  "/offers",
  "/table",
  "/about",
  "/guide",
  "/no-such-page",
];

for (const path of pages)
  test(`no Indic digits on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const text = await page.locator("body").innerText();
    const found = text.match(/[٠-٩۰-۹]+/g) ?? [];
    expect(found, `أرقام هندية في ${path}`).toEqual([]);
  });

test("Arabic number formatting uses Latin digits", async ({ page }) => {
  await page.goto("/");
  const out = await page.evaluate(() => [
    new Intl.NumberFormat("ar-SA-u-nu-latn").format(38880),
    new Date(Date.UTC(2026, 10, 29)).toLocaleDateString(
      "ar-SA-u-ca-gregory-nu-latn",
      { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" },
    ),
  ]);
  expect(out[0]).toBe("38,880");
  expect(out[1]).toContain("29");
  expect(out[1]).toContain("2026");
});
