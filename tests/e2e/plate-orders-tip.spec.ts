import { expect, test } from "@playwright/test";

/**
 * رقم الطلبات على صحون الرئيسية (طلب المالك 2026-12-03): الضغط عليه يُظهر «N طلب» ولا يختار الصحن،
 * ثم تختفي الرسالة.
 */
test("tapping a plate's order count explains it without selecting the plate", async ({
  page,
}) => {
  await page.goto("/");
  const badge = page.locator(".food-dish .order-badge").first();
  test.skip(
    (await badge.count()) === 0,
    "لا صحن عليه طلبات بلا قاعدة الاختبار",
  );
  const plate = badge.locator("xpath=ancestor::button[1]");
  const before = await plate.getAttribute("aria-pressed");
  await expect(plate).toHaveAttribute("aria-label", /\(\d+ طلب\)$/);
  await badge.click();
  const tip = plate.locator(".order-tip");
  await expect(tip).toHaveText(/^\d+ طلب$/);
  expect(await plate.getAttribute("aria-pressed")).toBe(before);
  await expect(tip).toBeHidden({ timeout: 4000 });
});
