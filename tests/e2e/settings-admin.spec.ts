import { expect, test, type Page } from "@playwright/test";
import {
  GENERAL_LINKS,
  SETTING_DEFAULTS,
  SETTING_TABS,
  SETTINGS,
} from "../../src/lib/admin-settings";
import { presetOf, SMS_PROVIDERS } from "../../src/lib/sms-providers";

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
    "الصفحة الرئيسية",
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

/* «الرسائل النصية» (2026-12-01): المزوّد وكل تجهيزاته من اللوحة للمدير العام، والمفتاح لا يُعرض. */
test("the SMS tab picks a provider, edits its settings, and saves the key without showing it", async ({
  page,
}, info) => {
  await asOwner(page);
  await page.route("**/api/admin/site-settings", (r) =>
    r.fulfill({
      json: {
        tabs: SETTING_TABS,
        links: GENERAL_LINKS,
        settings: Object.entries(SETTINGS).map(([key, d]) => ({ key, ...d })),
        values: SETTING_DEFAULTS,
      },
    }),
  );
  let sms = {
    source: "server",
    providers: SMS_PROVIDERS,
    config: { ...presetOf("taqnyat"), sender: "Jdatna" },
    tokenHint: "",
  };
  const sent: { method: string; body: unknown }[] = [];
  await page.route("**/api/admin/sms", (r) => {
    const method = r.request().method();
    const body = method === "GET" ? null : r.request().postDataJSON();
    if (method !== "GET") sent.push({ method, body });
    if (method === "PUT")
      sms = {
        ...sms,
        source: "panel",
        config: (body as { config: typeof sms.config }).config,
        tokenHint: "9f3a",
      };
    return r.fulfill({ json: method === "POST" ? { sent: true } : sms });
  });
  // مؤشر الربط وجدول الانقطاعات (2026-12-01).
  let checked = 0;
  await page.route("**/api/admin/sms/health", (r) => {
    if (r.request().method() === "POST") checked++;
    return r.fulfill({
      json: {
        health: {
          ok: false,
          at: "2026-12-01T09:30:00Z",
          lastOkAt: "2026-12-01T08:00:00Z",
          reason: "لا رد من المزوّد",
        },
        outages: [
          {
            id: "o1",
            provider: "تقنيات (Taqnyat)",
            startedAt: "2026-12-01T09:00:00Z",
            endedAt: null,
            detectedBy: "check",
            reason: "لا رد من المزوّد",
            failures: 3,
            minutes: 35,
          },
          {
            id: "o2",
            provider: "تقنيات (Taqnyat)",
            startedAt: "2026-11-28T14:00:00Z",
            endedAt: "2026-11-28T15:20:00Z",
            detectedBy: "send",
            reason: "فشل الإرسال",
            failures: 4,
            minutes: 80,
          },
        ],
        month: { count: 1, minutes: 35 },
      },
    });
  });
  await page.goto("/admin/settings");
  await page.getByRole("tab", { name: "الرسائل النصية" }).click();
  const health = page.getByRole("region", {
    name: "الربط مع مقدّم الخدمة متوقف",
  });
  await expect(health).toContainText("لا رد من المزوّد");
  await expect(health.getByRole("row")).toHaveCount(3);
  await expect(health).toContainText("قائم الآن");
  await expect(health).toContainText("1 ساعة 20 دقيقة");
  await health.getByRole("button", { name: "افحص الربط الآن" }).click();
  await expect.poll(() => checked).toBe(1);
  const download = page.waitForEvent("download");
  await health.getByRole("button", { name: "تنزيل الجدول (CSV)" }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^sms-outages-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  await page.screenshot({
    path: `test-results/settings-sms-health-${info.project.name}.png`,
    fullPage: true,
  });
  // عدد أرقام الرمز: قائمة بقيم ثابتة فقط.
  const length = page.getByLabel(/عدد أرقام رمز التحقق/);
  await expect(length.locator("option")).toHaveText([
    "4 أرقام",
    "5 أرقام",
    "6 أرقام",
    "7 أرقام",
    "8 أرقام",
  ]);
  const savedLength = page.waitForRequest(
    (r) => r.url().includes("/api/admin/site-settings") && r.method() === "PUT",
  );
  await length.selectOption("6");
  expect((await savedLength).postDataJSON()).toEqual({
    key: "otp.length",
    value: 6,
  });
  await expect(page.getByLabel("اسم المرسل (كما اعتمده المزوّد)")).toHaveValue(
    "Jdatna",
  );
  // مزوّد آخر يملأ تجهيزاته، ويبقى اسم المرسل.
  await page
    .getByLabel("مزوّد الخدمة")
    .selectOption({ label: "مسجات (Msegat)" });
  await page.getByText("تجهيزات متقدمة").click();
  await expect(page.getByLabel("رابط الواجهة (API URL)")).toHaveValue(
    "https://www.msegat.com/gw/sendsms.php",
  );
  await page
    .getByLabel("اسم المستخدم أو الحساب (إن طلبه المزوّد)")
    .fill("site-user");
  await page
    .getByLabel("مفتاح الواجهة (API)")
    .fill("tq_secret_key_123456789f3a");
  await page.screenshot({
    path: `test-results/settings-sms-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: "حفظ الحساب" }).click();
  await expect(page.getByRole("status")).toContainText("حُفظ حساب الرسائل");
  const put = sent.at(-1) as {
    method: string;
    body: { config: Record<string, unknown>; token: string };
  };
  expect(put.method).toBe("PUT");
  expect(put.body.token).toBe("tq_secret_key_123456789f3a");
  expect(put.body.config).toMatchObject({
    provider: "msegat",
    sender: "Jdatna",
    user: "site-user",
    url: "https://www.msegat.com/gw/sendsms.php",
    authName: "apiKey",
  });
  await expect(page.getByLabel("مفتاح الواجهة (API)")).toHaveValue("");
  await expect(page.getByRole("tabpanel")).toContainText("ينتهي بـ 9f3a");
  await expect(page.getByRole("tabpanel")).not.toContainText(
    "tq_secret_key_123456789f3a",
  );
  await page.getByLabel("جرّب الإرسال إلى جوال").fill("0500000001");
  await page.getByRole("button", { name: "أرسل رسالة تجربة" }).click();
  await expect(page.getByRole("status")).toContainText("أُرسلت رسالة التجربة");
});
