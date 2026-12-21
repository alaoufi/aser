import { test, expect, type Page } from "@playwright/test";

/**
 * «إشعارات هذا الجهاز» في صندوق الإشعارات (طلب المالك 2026-12-09): الحالة، والتفعيل، والإشعار التجريبي
 * الذي يصل بعد عشر ثوانٍ ليتأكد العضو أنه يصل والتطبيق مغلق. ردود محاكاة.
 */
async function open(
  page: Page,
  devices: { web: number; iphone: number },
  permission: NotificationPermission = "default",
) {
  // إذن الإشعارات ثابت في الاختبار: المتصفح الآلي يبدؤه «ممنوعًا» في بعض البيئات.
  await page.addInitScript((p) => {
    Object.defineProperty(Notification, "permission", { get: () => p });
  }, permission);
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "c1",
          name: "عميل",
          phone: "+966500000001",
          role: "customer",
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/notifications", (r) =>
    r.fulfill({ json: { items: [], unread: 0 } }),
  );
  await page.route("**/api/notifications/box**", (r) =>
    r.fulfill({ json: { items: [], more: false } }),
  );
  let tested = 0;
  await page.route("**/api/push/test", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({
        json: {
          devices: [
            {
              kind: "web",
              tail: "abc",
              service: "fcm.googleapis.com",
              lastAttemptAt: "2026-12-09T16:00:00Z",
              lastStatus: 201,
              lastError: null,
            },
            {
              kind: "web",
              tail: "old",
              service: "fcm.googleapis.com",
              lastAttemptAt: "2026-12-09T16:00:00Z",
              lastStatus: 403,
              lastError: "mismatched sender",
            },
          ],
        },
      });
    tested++;
    return r.fulfill({ json: { devices } });
  });
  await page.goto("/notifications");
  return { card: page.getByTestId("device-push"), tested: () => tested };
}

test("the device card shows the state, sends a test notification and reports each device", async ({
  page,
}, info) => {
  test.setTimeout(60_000);
  const { card, tested } = await open(page, { web: 1, iphone: 1 });
  await expect(
    card.getByRole("heading", { name: "إشعارات هذا الجهاز" }),
  ).toBeVisible();
  // متصفح الاختبار لم يأذن بالإشعارات بعد: «غير مفعّلة» وزر التفعيل.
  await expect(card).toContainText("الإشعارات غير مفعّلة على هذا الجهاز");
  await expect(
    card.getByRole("button", { name: "تفعيل الإشعارات" }),
  ).toBeVisible();
  await card.getByRole("button", { name: "أرسل إشعارًا تجريبيًا" }).click();
  await expect(card.getByRole("status")).toHaveText(
    "سيصلك إشعار تجريبي خلال 10 ثوانٍ على 2 جهاز، ويظهر في الإشعارات بالرقم ونغمة الجرس، ويُحذف بعد ساعة. أغلق التطبيق الآن لتتأكد أنه يصل وهو مغلق.",
  );
  expect(tested()).toBe(1);
  // بعد الإرسال: نتيجة كل جهاز كما ردّت الخدمة (2026-12-09).
  await expect(card.getByText("نتحقق من وصول الإشعار…")).toBeVisible();
  const report = card.getByTestId("device-push-report");
  await expect(report).toBeVisible({ timeout: 20_000 });
  await expect(report.locator("li").nth(0)).toContainText(
    "✓ قبلت خدمة Google الإشعار وأرسلته للجوال",
  );
  await expect(report.locator("li").nth(1)).toContainText(
    "✗ رفضت خدمة Google الإشعار (403: mismatched sender)",
  );
  await card.screenshot({
    path: info.outputPath(`device-push-${info.project.name}.png`),
  });
});

test("notifications blocked before: the card explains how to allow them", async ({
  page,
}) => {
  const { card } = await open(page, { web: 0, iphone: 0 }, "denied");
  await expect(card).toContainText(
    "منعتَ الإشعارات لهذا الموقع من قبل. اسمح بها من إعدادات المتصفح",
  );
  await expect(
    card.getByRole("button", { name: "تفعيل الإشعارات" }),
  ).toBeVisible();
});

test("without a registered device the test explains how to enable first", async ({
  page,
}) => {
  const { card } = await open(page, { web: 0, iphone: 0 });
  await card.getByRole("button", { name: "أرسل إشعارًا تجريبيًا" }).click();
  await expect(card.getByRole("status")).toHaveText(
    "لا يوجد جهاز مسجل لإشعارات حسابك. فعّل الإشعارات أولًا ثم جرّب.",
  );
});

// بلاغ المالك 2026-12-21: «إذا فعّلت الإشعارات على الصامت ما يعطي رسالة تأكيد». بعد ربط الجهاز فعلًا تظهر رسالة
// واضحة في البطاقة وأسفل الشاشة. الإذن واشتراك المتصفح محاكاة (لا خدمة إشعارات في الاختبار).
test("enabling notifications confirms clearly once the device is linked", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let sub: unknown = null;
    Notification.requestPermission = async () => "granted";
    const fake = {
      endpoint: "https://fcm.googleapis.com/fcm/send/test-device-1234",
      toJSON: () => ({
        endpoint: "https://fcm.googleapis.com/fcm/send/test-device-1234",
        keys: { p256dh: "x", auth: "y" },
      }),
      unsubscribe: async () => true,
    };
    const patch = (reg: ServiceWorkerRegistration | undefined) => {
      if (!reg) return reg;
      Object.defineProperty(reg, "pushManager", {
        configurable: true,
        value: {
          getSubscription: async () => sub,
          subscribe: async () => {
            sub = fake;
            return fake;
          },
        },
      });
      return reg;
    };
    const sw = navigator.serviceWorker;
    const getReg = sw.getRegistration.bind(sw);
    sw.getRegistration = async (...a: Parameters<typeof getReg>) =>
      patch(await getReg(...a));
    const reg = sw.register.bind(sw);
    sw.register = async (...a: Parameters<typeof reg>) =>
      patch(await reg(...a))!;
    Object.defineProperty(sw, "ready", {
      get: () => getReg("/").then((r) => patch(r)!),
    });
  });
  await page.route("**/api/push/subscribe", (r) =>
    r.fulfill({ json: { ok: true } }),
  );
  await page.route("**/api/push/key", (r) =>
    r.fulfill({
      json: {
        publicKey:
          "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
      },
    }),
  );
  // الإذن ممنوح من المتصفح والجهاز غير مربوط بعد: الحالة «غير مفعّلة» حتى يُضغط «تفعيل».
  const { card } = await open(page, { web: 1, iphone: 0 }, "granted");
  await card.getByRole("button", { name: "تفعيل الإشعارات" }).click();
  const text =
    "✓ فُعّلت الإشعارات على هذا الجهاز وحُفظت في حسابك. تصلك ولو كان الجوال على الصامت (بلا صوت).";
  await expect(card.getByRole("status")).toHaveText(text);
  await expect(page.locator(".save-toast")).toContainText("فُعّلت الإشعارات");
});
