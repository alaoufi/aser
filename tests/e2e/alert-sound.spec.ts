import { test, expect, type Page } from "@playwright/test";

/**
 * التنبيه الصوتي (طلب المالك 2026-12-09: «ضروري تنبيه صوتي ولو نغمة واحدة»): مشغّل صوت يُفتح بأول لمسة،
 * ونغمة لرسالة تصل والمحادثة مفتوحة، ولإشعار جديد في الجرس، ورقم على «المحادثات» في قائمة الجوال.
 * المشغّل محاكى: نعدّ النغمات التي بدأت فعلًا.
 */
const id = "66666666-6666-4666-8666-666666666666";

async function setup(page: Page, unread: { total: number }, notif: number[]) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__tones = 0;
    w.__contexts = 0;
    class FakeContext {
      state = "suspended";
      currentTime = 0;
      destination = {};
      constructor() {
        w.__contexts = (w.__contexts as number) + 1;
      }
      resume() {
        this.state = "running";
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
      createBuffer() {
        return {};
      }
      createBufferSource() {
        return { connect() {}, start() {} };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect: (x: unknown) => x,
        };
      }
      createOscillator() {
        return {
          frequency: { value: 0 },
          connect: (x: unknown) => x,
          start() {
            w.__tones = (w.__tones as number) + 1;
          },
          stop() {},
        };
      }
    }
    w.AudioContext = FakeContext;
  });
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
  await page.route("**/api/producer/status", (r) =>
    r.fulfill({ json: { state: null } }),
  );
  await page.route("**/api/conversations/unread", (r) =>
    r.fulfill({
      json: {
        total: unread.total,
        conversations: unread.total
          ? [
              {
                id,
                title: "أسرة الجريش",
                unread: unread.total,
                lastAt: "2026-12-09T09:00:00.000Z",
                preview: "طلبك جاهز",
              },
            ]
          : [],
      },
    }),
  );
  let calls = 0;
  await page.route("**/api/notifications", (r) =>
    r.fulfill({
      json: {
        unread: notif[Math.min(calls++, notif.length - 1)],
        items: [],
      },
    }),
  );
}
const tones = (page: Page) =>
  page.evaluate(() => (window as unknown as { __tones: number }).__tones);

test("an incoming message in the open chat plays a tone after the first touch", async ({
  page,
}) => {
  await setup(page, { total: 0 }, [0]);
  let extra = false;
  const message = (mid: string, body: string, mine: boolean, at: string) => ({
    id: mid,
    body,
    mine,
    createdAt: at,
    voiceMs: null,
    image: null,
  });
  const thread = () => ({
    conversation: {
      id,
      title: "أسرة الجريش",
      side: "customer",
      producerSlug: "family-test",
      blocked: false,
      blockedByMe: false,
    },
    messages: [
      message("m1", "السلام عليكم", true, "2026-12-09T09:00:00.000Z"),
      ...(extra
        ? [message("m2", "طلبك جاهز", false, "2026-12-09T09:01:00.000Z")]
        : []),
    ],
  });
  await page.route("**/api/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  await page.route(`**/api/conversations/${id}**`, (r) =>
    r.fulfill({ json: thread() }),
  );
  await page.goto(`/messages?c=${id}`);
  const view = page.getByRole("region", { name: "المحادثة" });
  await expect(view.getByText("السلام عليكم")).toBeVisible();
  // أول لمسة تفتح الصوت.
  await view.getByLabel("اكتب رسالة").click();
  expect(await tones(page)).toBe(0);
  // تصل رسالة من الأسرة: نغمة.
  extra = true;
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(view.getByText("طلبك جاهز")).toBeVisible();
  await expect.poll(() => tones(page)).toBeGreaterThan(0);
  // مشغّل واحد للصفحة كلها.
  expect(
    await page.evaluate(
      () => (window as unknown as { __contexts: number }).__contexts,
    ),
  ).toBe(1);
});

test("a new notification in the bell plays a tone", async ({ page }) => {
  await setup(page, { total: 0 }, [1, 1, 2]);
  await page.goto("/");
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await expect(page.locator(".notif-count").first()).toHaveText("1");
  expect(await tones(page)).toBe(0);
  // يزيد العدد: نغمة.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".notif-count").first()).toHaveText("2");
  await expect.poll(() => tones(page)).toBeGreaterThan(0);
});

test("the mobile menu shows the number of new messages on «المحادثات»", async ({
  page,
}) => {
  await setup(page, { total: 3 }, [0]);
  await page.goto("/");
  // نافذة «لديك رسالة» تظهر بنغمة؛ تُغلق ثم يُفتح ☰.
  await page.getByRole("dialog").getByRole("button").last().click();
  if ((page.viewportSize()?.width ?? 1280) > 850) {
    await expect(
      page.locator(".messages-link .messages-badge").first(),
    ).toHaveText("3");
    return;
  }
  await page.locator(".site-header > .mobile-nav > summary").click();
  const link = page
    .getByRole("navigation", { name: "التنقل للجوال" })
    .getByRole("link", { name: "المحادثات، 3 رسالة جديدة" });
  await expect(link).toBeVisible();
  await expect(link.locator(".menu-badge")).toHaveText("3");
});
