import { expect, test } from "@playwright/test";

/**
 * البحث العام في الرئيسية (طلب المالك 2026-12-12): سطر الكلمة وزر البحث، وتحته المنطقة والمدينة والقسم
 * قوائم منسدلة بارتفاع واحد. على كل عرض جوال: لا تمرير أفقي، وعبارة الخانة كاملة.
 */
for (const width of [320, 360, 390, 412]) {
  test(`home search row and its three lists fit at ${width}px`, async ({
    browser,
  }) => {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: true,
      isMobile: true,
    });
    await page.goto("/");
    const search = page.getByRole("search", { name: "البحث في الموقع" });
    await expect(search).toBeVisible();
    const lists = search.getByRole("combobox");
    await expect(lists).toHaveCount(3);
    const r = await page.evaluate(() => {
      const boxes = [
        ...document.querySelectorAll(".site-search-filters select"),
      ].map((el) => el.getBoundingClientRect());
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        heights: boxes.map((b) => Math.round(b.height)),
        tops: boxes.map((b) => Math.round(b.top)),
        inputWidth: document.querySelector<HTMLInputElement>(
          ".site-search-text input",
        )!.clientWidth,
      };
    });
    expect(r.overflow).toBe(false);
    expect(new Set(r.heights).size).toBe(1);
    expect(new Set(r.tops).size).toBe(1);
    expect(r.heights[0]).toBeGreaterThanOrEqual(44);
    expect(r.inputWidth).toBeGreaterThan(width * 0.5);
    await page.close();
  });
}
