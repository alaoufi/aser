import { expect, test } from "@playwright/test";

/**
 * الضغط على الإشعار والموقع أو التطبيق في الخلفية يفتح إجراءه نفسه (طلب المالك 2026-11-29).
 */
test("a service worker open request moves the page to the notification link", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // يُعاد الإرسال حتى يجهز مستمع الصفحة بعد التحميل.
  await expect
    .poll(async () => {
      await page
        .evaluate(() =>
          navigator.serviceWorker.dispatchEvent(
            new MessageEvent("message", {
              data: { type: "jdatna:open", url: "/browse" },
            }),
          ),
        )
        .catch(() => {});
      return new URL(page.url()).pathname;
    })
    .toBe("/browse");
  await expect(page).toHaveURL(/\/browse$/);
});

test("an outside link in an open request is ignored", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "jdatna:open", url: "https://example.com/x" },
      }),
    ),
  );
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/127\.0\.0\.1:3000\/$/);
});

test("the iPhone app listens for taps as soon as it opens, before the session loads", async ({
  page,
}) => {
  await page.route("**/api/session", async (r) => {
    await new Promise((s) => setTimeout(s, 3000));
    await r.fulfill({ json: { user: null, registrationOpen: true } });
  });
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__taps = [];
    w.Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        PushNotifications: {
          checkPermissions: async () => ({ receive: "granted" }),
          requestPermissions: async () => ({ receive: "granted" }),
          register: async () => {},
          addListener: (event: string, fn: (d: unknown) => void) => {
            if (event === "pushNotificationActionPerformed")
              (w.__taps as unknown[]).push(fn);
            return { remove: async () => {} };
          },
        },
      },
    };
  });
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          ((window as unknown as { __taps: unknown[] }).__taps ?? []).length,
      ),
    )
    .toBe(1);
  await page.evaluate(() =>
    (window as unknown as { __taps: ((d: unknown) => void)[] }).__taps[0]({
      notification: { data: { url: "/offers" } },
    }),
  );
  await expect(page).toHaveURL(/\/offers$/);
});
