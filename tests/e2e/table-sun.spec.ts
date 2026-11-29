import { expect, test } from "@playwright/test";

/**
 * «ضوء على المائدة» (9.18.2.9، اختيار المالك B): شعاع يعبر «مائدة اليوم» بحركة transform،
 * لا يمنع الضغط على الأطباق، ويختفي مع تقليل الحركة.
 */
const sun = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const top = document.querySelector(".today-table .table-top");
    if (!top) return null;
    const cs = getComputedStyle(top, "::after");
    return {
      display: cs.display,
      animation: cs.animationName,
      pointer: cs.pointerEvents,
    };
  });

test("a warm light crosses today's table without blocking the dishes", async ({
  page,
}) => {
  await page.goto("/");
  const s = await sun(page);
  test.skip(!s, "No today's table without products");
  expect(s).toEqual({
    display: "block",
    animation: "table-sun-rtl",
    pointer: "none",
  });
});

test("reduced motion removes the light", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const s = await sun(page);
  test.skip(!s, "No today's table without products");
  expect(s?.display).toBe("none");
});
