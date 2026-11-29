import { expect, test } from "@playwright/test";

/**
 * هوية كل قسم في الرئيسية (طلب المالك 2026-11-29، البديل C): لون خاص، وشكل نجدي، وزخرفة سدو.
 * الأقسام لا تظهر إلا بمنتجات قابلة للطلب، فيحتاج قاعدة الاختبار.
 */
for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1366, height: 900 },
]) {
  test(`each category has its own colour, shape and motif (${viewport.width}px)`, async ({
    page,
  }) => {
    test.skip(
      process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
      "يحتاج قاعدة الاختبار",
    );
    await page.setViewportSize(viewport);
    await page.goto("/");
    const tiles = page.locator(".category-tile");
    test.skip((await tiles.count()) === 0, "لا أقسام فيها منتجات في القاعدة");
    const info = await tiles.evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el);
        const emblem = el.querySelector(".category-emblem") as HTMLElement;
        return {
          cls: el.className,
          tone: style.getPropertyValue("--tone").trim(),
          emblemBg: getComputedStyle(emblem).backgroundColor,
          overflow: el.scrollWidth > el.clientWidth + 1,
        };
      }),
    );
    for (const t of info) {
      expect(t.cls).toMatch(/shape-(arch|dome|door|parapet)/);
      expect(t.cls).toMatch(/motif-[a-z]+/);
      expect(t.tone).toMatch(/^#[0-9a-f]{6}$/i);
      // الرسم أبيض في دائرة بلون القسم.
      expect(t.emblemBg).not.toBe("rgba(0, 0, 0, 0)");
      expect(t.overflow).toBe(false);
    }
    // الألوان مختلفة بين الأقسام.
    if (info.length > 1) {
      expect(new Set(info.map((t) => t.tone)).size).toBeGreaterThan(1);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}
