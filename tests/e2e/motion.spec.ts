import { expect, test } from "@playwright/test";

/**
 * «تقديم الصحن» (اختيار المالك 2026-11-29): البطاقات تظهر كاملة بعد دخولها الشاشة،
 * وبلا أي حركة لمن أطفأ الحركة في جهازه.
 */
test("cards end fully visible after scrolling into view", async ({ page }) => {
  await page.goto("/browse");
  const card = page.locator(".product-card, .category-tile").first();
  test.skip((await card.count()) === 0, "لا بطاقات بلا قاعدة الاختبار");
  await card.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 200);
  await expect
    .poll(() => card.evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeGreaterThan(0.95);
});

test("no card motion with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/browse");
  const card = page.locator(".product-card, .category-tile").first();
  test.skip((await card.count()) === 0, "لا بطاقات بلا قاعدة الاختبار");
  expect(await card.evaluate((el) => getComputedStyle(el).animationName)).toBe(
    "none",
  );
});

test("mobile header stays compact and pinned while scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const header = page.locator(".site-header");
  expect((await header.boundingBox())?.height).toBeLessThanOrEqual(64);
  await page.mouse.wheel(0, 900);
  await expect
    .poll(async () => (await header.boundingBox())?.y ?? -1)
    .toBeLessThanOrEqual(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
