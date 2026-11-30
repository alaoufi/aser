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

/* مراجعة Impeccable على 9.18.2.5 (2026-11-30). */
test("serve motion starts half visible and is limited to product cards", async ({
  page,
}) => {
  await page.goto("/browse");
  const card = page.locator(".product-card").first();
  test.skip((await card.count()) === 0, "لا بطاقات بلا قاعدة الاختبار");
  const first = await card.evaluate((el) => {
    const a = el.getAnimations()[0] as Animation & { effect: KeyframeEffect };
    return a ? a.effect.getKeyframes()[0].opacity : null;
  });
  test.skip(first === null, "المتصفح لا يدعم الحركة المرتبطة بالتمرير");
  expect(Number(first)).toBe(0.5);
  await page.goto("/");
  const family = page.locator(".producer-card, .category-tile").first();
  if ((await family.count()) > 0)
    expect(
      await family.evaluate((el) => getComputedStyle(el).animationName),
    ).not.toBe("fx-serve");
});

test("golden ring still confirms the press with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const plus = page.locator(".bottom-nav-plus");
  test.skip(!(await plus.isVisible()), "لا شريط سفلي");
  const circle = page.locator(".bottom-nav-plus-circle");
  const box = await plus.boundingBox();
  if (!box) return;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(
    await circle.evaluate((el) => getComputedStyle(el).boxShadow),
  ).toContain("201, 161, 74");
  expect(await circle.evaluate((el) => getComputedStyle(el).transform)).toBe(
    "none",
  );
  await page.mouse.up();
});

test("iOS gets a touchstart listener so :active applies", async ({ page }) => {
  await page.goto("/");
  expect(await page.content()).toContain('addEventListener("touchstart"');
});
