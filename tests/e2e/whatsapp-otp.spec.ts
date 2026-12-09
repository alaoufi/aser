import { test, expect } from "@playwright/test";

/** رمز التحقق عبر واتساب أو رسالة نصية (طلب المالك 2026-12-08)، وأرقام العالم عبر واتساب. */
test("signup lets the member pick WhatsApp or SMS, and a foreign number goes by WhatsApp", async ({
  page,
}, info) => {
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: null, registrationOpen: true } }),
  );
  await page.route("**/api/auth/otp-channels", (r) =>
    r.fulfill({ json: { whatsapp: true } }),
  );
  await page.route("**/api/auth/request-otp", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill({ json: { challengeId: "c-" + sent.length } });
  });
  await page.goto("/login");
  await page
    .getByRole("button", { name: "إنشاء حساب جديد", exact: true })
    .click();
  const choice = page.getByTestId("otp-channel");
  await expect(choice).toBeVisible();
  // الافتراضي واتساب، ويمكن اختيار الرسالة النصية.
  await expect(choice.getByRole("radio", { name: "واتساب" })).toBeChecked();
  await page.getByLabel("رقم الجوال", { exact: true }).fill("0500000001");
  await page.getByLabel("كلمة المرور", { exact: true }).fill("ab#1");
  await page.getByLabel("تأكيد كلمة المرور").fill("ab#1");
  await choice.getByRole("radio", { name: "رسالة نصية" }).check();
  await page.screenshot({ path: info.outputPath("otp-channel.png") });
  await page.getByRole("button", { name: "أرسل رمز التحقق" }).click();
  await expect(page.getByTestId("otp-sent")).toContainText("برسالة نصية");
  expect(sent.at(-1)).toEqual({
    phone: "0500000001",
    purpose: "signup",
    channel: "sms",
  });
  // تغيير الرقم إلى رقم من خارج المملكة: واتساب وحده.
  await page.getByRole("button", { name: "تغيير الرقم" }).click();
  await page.getByLabel("رقم الجوال", { exact: true }).fill("+971501234567");
  await page.getByLabel("كلمة المرور", { exact: true }).fill("ab#1");
  await page.getByLabel("تأكيد كلمة المرور").fill("ab#1");
  await expect(choice).toContainText("يصلك الرمز عبر واتساب");
  await expect(choice.getByRole("radio")).toHaveCount(0);
  await page.getByRole("button", { name: "أرسل رمز التحقق" }).click();
  await expect(page.getByTestId("otp-sent")).toContainText(
    "أرسلنا رمز التحقق من أكلات جدتنا إلى واتساب على الرقم +971501234567",
  );
  // اسم الحساب الموحّد لم يُحدَّد بعد: لا يظهر سطره.
  await expect(page.getByTestId("otp-sender")).toHaveCount(0);
  expect(sent.at(-1)).toMatchObject({
    phone: "+971501234567",
    channel: "whatsapp",
  });
  // الصفحة من اليمين لليسار.
  expect(await page.evaluate(() => document.documentElement.dir)).toBe("rtl");
});

test("without WhatsApp enabled there is no choice and the code goes by SMS", async ({
  page,
}) => {
  let body: Record<string, unknown> | undefined;
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: null, registrationOpen: true } }),
  );
  await page.route("**/api/auth/otp-channels", (r) =>
    r.fulfill({ json: { whatsapp: false } }),
  );
  await page.route("**/api/auth/request-otp", (r) => {
    body = r.request().postDataJSON();
    return r.fulfill({ json: { challengeId: "c" } });
  });
  await page.goto("/login");
  await page
    .getByRole("button", { name: "إنشاء حساب جديد", exact: true })
    .click();
  await expect(page.getByTestId("otp-channel")).toHaveCount(0);
  await page.getByLabel("رقم الجوال", { exact: true }).fill("0500000001");
  await page.getByLabel("كلمة المرور", { exact: true }).fill("ab#1");
  await page.getByLabel("تأكيد كلمة المرور").fill("ab#1");
  await page.getByRole("button", { name: "أرسل رمز التحقق" }).click();
  await expect.poll(() => body?.channel).toBe("sms");
});
