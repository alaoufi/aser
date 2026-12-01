import { expect, test, type Page } from "@playwright/test";
import {
  GENERAL_LINKS,
  SETTING_DEFAULTS,
  SETTING_TABS,
  SETTINGS,
} from "../../src/lib/admin-settings";

/** «الإعدادات» بتبويبات في لوحة الإدارة (2026-12-01). ردود محاكاة. */
async function asOwner(page: Page) {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "a",
          name: "المدير",
          phone: "+966500000009",
          role: "admin",
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/producers/pending", (r) =>
    r.fulfill({ json: { count: 0 } }),
  );
  await page.route("**/api/admin/menu-layout", (r) =>
    r.fulfill({ json: { layout: null } }),
  );
}

test("settings tabs: general links, then edit a value and switch a toggle", async ({
  page,
}, info) => {
  await asOwner(page);
  const values: Record<string, number | boolean> = { ...SETTING_DEFAULTS };
  const saved: unknown[] = [];
  const body = () => ({
    tabs: SETTING_TABS,
    links: GENERAL_LINKS,
    settings: Object.entries(SETTINGS).map(([key, d]) => ({ key, ...d })),
    values,
  });
  await page.route("**/api/admin/site-settings", (r) => {
    if (r.request().method() === "PUT") {
      const b = r.request().postDataJSON();
      saved.push(b);
      values[b.key] = b.value;
    }
    return r.fulfill({ json: body() });
  });
  await page.goto("/admin/settings");
  const tabs = page.getByRole("tablist", { name: "أقسام الإعدادات" });
  await expect(tabs.getByRole("tab")).toHaveText([
    "عام",
    "الطلبات والاستلام",
    "التقييم والشهادة",
    "الدخول والتحقق",
  ]);
  await expect(
    page.getByRole("tabpanel").getByRole("link", { name: /نصوص الموقع/ }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/settings-general-${info.project.name}.png`,
    fullPage: true,
  });
  await tabs.getByRole("tab", { name: "الطلبات والاستلام" }).click();
  const minutes = page.getByLabel(/مهلة إلغاء الطلب بعد الاتفاق/);
  await expect(minutes).toHaveValue("10");
  await minutes.fill("30");
  await page
    .getByRole("listitem")
    .filter({ has: minutes })
    .getByRole("button", { name: "حفظ" })
    .click();
  await expect(page.getByRole("status")).toContainText("حُفظ الإعداد");
  expect(saved.at(-1)).toEqual({ key: "order.cancelMinutes", value: 30 });
  await page.getByLabel(/التذكير اليومي بالإشعار/).uncheck();
  await expect
    .poll(() => saved.at(-1))
    .toEqual({ key: "receipt.reminders", value: false });
  await page.screenshot({
    path: `test-results/settings-orders-${info.project.name}.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
