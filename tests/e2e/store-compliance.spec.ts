import { test, expect, type Page } from "@playwright/test";
import { answerConfirm } from "./confirm";

const member = {
  id: "c1",
  name: "عميل المتجر",
  phone: "+966500000001",
  role: "customer",
  permissions: [],
};
const signedIn = (page: Page) =>
  page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: member, registrationOpen: true } }),
  );

test("store pages: support, account deletion and app verification files are public", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const footer = page.locator("footer");
  // الدعم في التذييل البني، وحذف الحساب داخل الحساب لا في التذييل.
  await expect(footer.getByRole("link", { name: "حذف الحساب" })).toHaveCount(0);
  await expect(
    footer.getByRole("link", { name: "الدعم والتواصل" }),
  ).toHaveAttribute("href", "/support");
  await page.goto("/support");
  await expect(
    page.getByRole("heading", { name: "الدعم والتواصل", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "الإبلاغ عن محتوى أو مستخدم" }),
  ).toBeVisible();
  await expect(page.getByText("0500785596")).toBeVisible();
  await page.goto("/account/delete");
  await expect(
    page.getByRole("heading", { name: "حذف الحساب", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "سجّل الدخول" })).toBeVisible();
  // تطبيق Google Play مربوط بالموقع: الحزمة وبصمة توقيع Google وبصمة الرفع.
  const links = await (
    await request.get("/.well-known/assetlinks.json")
  ).json();
  expect(links[0].target.package_name).toBe("com.jdatna.app");
  expect(links[0].target.sha256_cert_fingerprints).toEqual(
    expect.arrayContaining([
      "44:E3:68:B2:E0:67:D3:ED:83:C3:A6:71:32:2F:08:84:15:A8:3D:03:D3:3A:6A:EA:F3:83:B7:CC:95:69:BA:3C",
      "6B:DB:F8:75:9A:D3:D2:6C:7C:37:70:C5:97:D0:AA:F0:D6:C6:68:8C:C5:9F:F3:C0:41:B9:B7:08:5A:49:B7:20",
    ]),
  );
  const aasa = await (
    await request.get("/.well-known/apple-app-site-association")
  ).json();
  expect(aasa.applinks.details[0].appIDs).toContain(
    "F6RN596WCX.com.jdatna.app",
  );
  expect(aasa.webcredentials.apps).toContain("F6RN596WCX.com.jdatna.app");
});

test("a member deletes their account from inside the app after typing the confirmation", async ({
  page,
}) => {
  await signedIn(page);
  let body: unknown;
  await page.route("**/api/account/delete", async (r) => {
    body = r.request().postDataJSON();
    await r.fulfill({ json: { deleted: true } });
  });
  await page.goto("/account/delete");
  const button = page.getByRole("button", { name: "حذف حسابي نهائيًا" });
  await expect(button).toBeDisabled();
  await page.getByLabel("اكتب «حذف حسابي» للتأكيد").fill("حذف حسابي");
  await button.click();
  await answerConfirm(page);
  await expect(page.getByText("حُذف حسابك نهائيًا")).toBeVisible();
  expect(body).toEqual({ confirm: "حذف حسابي" });
});

test("a conversation can be reported and blocked from its options menu", async ({
  page,
}) => {
  await signedIn(page);
  const id = "22222222-2222-4222-8222-222222222222";
  const patches: unknown[] = [];
  await page.route("**/api/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  await page.route(`**/api/conversations/${id}**`, async (r) => {
    if (r.request().method() === "PATCH") {
      const b = r.request().postDataJSON();
      patches.push(b);
      return r.fulfill({
        json:
          b.action === "report"
            ? {
                reported: true,
                blocked: Boolean(b.block),
                blockedByMe: Boolean(b.block),
              }
            : { reported: false, blocked: true, blockedByMe: true },
      });
    }
    return r.fulfill({
      json: {
        conversation: {
          id,
          title: "أسرة مزعجة",
          side: "customer",
          producerSlug: "family-x",
          blocked: false,
          blockedByMe: false,
        },
        messages: [],
      },
    });
  });
  await page.goto(`/messages?c=${id}`);
  await page.getByLabel("خيارات المحادثة").click();
  await page.getByRole("button", { name: "إبلاغ عن المحادثة" }).click();
  const form = page.getByRole("form", { name: "إبلاغ عن المحادثة" });
  await form.getByLabel("سبب البلاغ").fill("رسائل مزعجة متكررة");
  await form.getByRole("button", { name: "إرسال البلاغ" }).click();
  await expect(page.getByText("وصل بلاغك للإدارة")).toBeVisible();
  expect(patches[0]).toEqual({
    action: "report",
    reason: "رسائل مزعجة متكررة",
    block: true,
  });
  await expect(page.getByText(/حظرت هذه المحادثة/)).toBeVisible();
  await expect(page.getByLabel("اكتب رسالة")).toHaveCount(0);
});

test("an empty today's table shows a bouquet waiting for offers", async ({
  page,
}) => {
  await page.goto("/");
  const table = page.getByRole("region", { name: "مائدة اليوم" });
  await expect(table.locator(".table-bouquet")).toBeVisible();
  await expect(table).toContainText("بانتظار العروض");
});

test("inside my account, deleting takes three confirmations and can be cancelled", async ({
  page,
}) => {
  await signedIn(page);
  await page.route("**/api/orders", (r) => r.fulfill({ json: { orders: [] } }));
  let deleted = 0;
  await page.route("**/api/account/delete", async (r) => {
    deleted++;
    await r.fulfill({ json: { deleted: true } });
  });
  await page.goto("/orders");
  await page.getByRole("button", { name: "حذف حسابي" }).click();
  const warn = page.getByRole("alertdialog", { name: "هل تريد حذف حسابك؟" });
  await expect(warn).toContainText("تبقى المحادثات فقط");
  await warn.getByRole("button", { name: "تراجع، أبقِ حسابي" }).click();
  await expect(warn).toHaveCount(0);

  await page.getByRole("button", { name: "حذف حسابي" }).click();
  await page.getByRole("button", { name: "نعم، أريد الحذف" }).click();
  await page.getByLabel("اكتب «حذف حسابي» للتأكيد").fill("حذف حسابي");
  // رفض التأكيد الأخير لا يحذف.
  await page.getByRole("button", { name: "حذف حسابي نهائيًا" }).click();
  await answerConfirm(page, { yes: false });
  await expect.poll(() => deleted).toBe(0);
  await page.getByRole("button", { name: "حذف حسابي نهائيًا" }).click();
  await answerConfirm(page);
  await expect(page.getByText("حُذف حسابك نهائيًا")).toBeVisible();
  expect(deleted).toBe(1);
});

test("inside the iPhone app the browser-only add-to-home-screen notifications bar is hidden", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  });
  // حالة الإشعارات ثابتة «لم يُسأل بعد» (متصفح CI يرفضها مسبقًا فيختفي الشريط في الحالتين).
  await context.addInitScript(() => {
    if ("Notification" in window)
      Object.defineProperty(Notification, "permission", {
        get: () => "default",
      });
  });
  const page = await context.newPage();
  await signedIn(page);
  // في المتصفح يظهر شريط «فعّل الإشعارات».
  await page.goto("/orders");
  await expect(page.locator(".push-bar")).toBeVisible();
  // داخل التطبيق (يفتح بـ ?source=ios) لا يظهر، ويبقى مخفيًا عند التنقل.
  const app = await context.newPage();
  await signedIn(app);
  await app.goto("/?source=ios");
  // ينتظر حفظ «داخل التطبيق» بعد تحميل الصفحة، قبل التنقل (نسخة الإنتاج أسرع من التطوير).
  await expect
    .poll(() => app.evaluate(() => Object.values({ ...sessionStorage })))
    .toContain("ios");
  await app.goto("/orders");
  await expect(app.getByRole("heading", { name: "طلباتي" })).toBeVisible();
  await expect(app.locator(".push-bar")).toHaveCount(0);
  await context.close();
});

// تطبيق الآيفون: شريط «فعّل الإشعارات» نفسه كما في أندرويد، والإذن والرمز من إضافة إشعارات Apple
// في التطبيق (Capacitor PushNotifications)، والرمز يُربط بالحساب.
test("inside the iPhone app the notifications bar asks once and links the device to the account", async ({
  browser,
}) => {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  });
  await context.addInitScript(() => {
    const listeners: Record<string, (d: unknown) => void> = {};
    const state = { receive: "prompt" };
    (window as unknown as { Capacitor: unknown }).Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        PushNotifications: {
          checkPermissions: async () => ({ ...state }),
          requestPermissions: async () => {
            state.receive = "granted";
            return { ...state };
          },
          register: async () => {
            setTimeout(
              () => listeners.registration?.({ value: "c".repeat(64) }),
              10,
            );
          },
          addListener: async (event: string, fn: (d: unknown) => void) => {
            listeners[event] = fn;
            return { remove: async () => {} };
          },
        },
      },
    };
  });
  const page = await context.newPage();
  await signedIn(page);
  const tokens: string[] = [];
  await page.route("**/api/push/apns", async (r) => {
    tokens.push(JSON.parse(r.request().postData() || "{}").token);
    await r.fulfill({ json: { registered: true } });
  });
  await page.goto("/orders");
  const bar = page.locator(".push-bar");
  await expect(bar).toBeVisible();
  await bar.getByRole("button").first().click();
  await expect(bar).toHaveCount(0);
  await expect.poll(() => tokens).toEqual(["c".repeat(64)]);
  await context.close();
});
