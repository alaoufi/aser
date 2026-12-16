import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("jdatna:family-welcome", "1");
    } catch {}
  });
});

test("a new message pops a strong alert, shows the unread badge and opens the conversation", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "member-1",
          name: "عضو",
          phone: "+966500000010",
          role: "customer",
          permissions: [],
        },
        registrationOpen: true,
      },
    }),
  );
  let unread = {
    total: 2,
    conversations: [
      {
        id: "00000000-0000-4000-8000-0000000000c1",
        title: "مطبخ أم محمد",
        preview: "الجريش جاهز، متى تستلم؟",
        unread: 2,
        lastAt: "2026-11-10T12:00:00Z",
      },
    ],
  };
  await page.route("**/api/conversations/unread", (r) =>
    r.fulfill({ json: unread }),
  );
  await page.goto("/");

  const alert = page.getByRole("dialog", {
    name: "لديك رسالة في المحادثات (2)",
  });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("مطبخ أم محمد");
  await expect(alert).toContainText("الجريش جاهز، متى تستلم؟");
  await expect(
    page.getByRole("link", { name: "المحادثات، 2 رسالة جديدة" }).first(),
  ).toBeAttached();

  // «لاحقًا» يغلقها ولا تعود لنفس الرسائل، وتبقى الشارة.
  await alert.getByRole("button", { name: "لاحقًا" }).click();
  await expect(alert).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole("link", { name: "المحادثات، 2 رسالة جديدة" }).first(),
  ).toBeAttached();
  await expect(alert).toBeHidden();

  // رسالة أحدث تعيد التنبيه، و«فتح المحادثة» يذهب إليها.
  unread = {
    total: 3,
    conversations: [
      { ...unread.conversations[0], unread: 3, lastAt: "2026-11-10T12:05:00Z" },
    ],
  };
  await page.reload();
  const again = page.getByRole("dialog", {
    name: "لديك رسالة في المحادثات (3)",
  });
  await expect(again).toBeVisible();
  await again.getByRole("link", { name: "فتح المحادثة والرد" }).click();
  await expect(page).toHaveURL(
    /\/messages\?c=00000000-0000-4000-8000-0000000000c1/,
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("in the conversations page the alert shows for other conversations, never for the open one", async ({
  page,
  request,
}) => {
  // طلب المالك 2026-12-16: «ضروري يصله تنبيه… المهم ليس على المحادثة».
  const c1 = "00000000-0000-4000-8000-0000000000c1";
  const c2 = "00000000-0000-4000-8000-0000000000c2";
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "member-1",
          name: "عضو",
          phone: "+966500000010",
          role: "customer",
          permissions: [],
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/conversations/unread", (r) =>
    r.fulfill({
      json: {
        total: 1,
        conversations: [
          {
            id: c1,
            title: "مطبخ أم محمد",
            preview: "رد جديد",
            unread: 1,
            lastAt: "2026-12-16T12:00:00Z",
          },
        ],
      },
    }),
  );
  await page.route("**/api/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  for (const id of [c1, c2])
    await page.route(`**/api/conversations/${id}**`, (r) =>
      r.fulfill({
        json: {
          conversation: {
            id,
            title: "محادثة",
            side: "customer",
            kind: "family",
            producerSlug: "x",
          },
          messages: [],
          side: "customer",
          products: [],
          orders: [],
        },
      }),
    );
  // في محادثة أخرى: يظهر التنبيه برد المحادثة الأولى.
  await page.goto(`/messages?c=${c2}`);
  await expect(
    page.getByRole("dialog", { name: "لديك رسالة في المحادثات (1)" }),
  ).toBeVisible();
  // في المحادثة نفسها: لا تنبيه.
  await page.goto(`/messages?c=${c1}`);
  await page.waitForTimeout(800);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // إشعار الجوال: يُكتم فقط إن كانت المحادثة نفسها مفتوحة وظاهرة.
  const sw = await (await request.get("/sw.js")).text();
  expect(sw).toContain("w.focused");
  expect(sw).toContain('searchParams.get("c")');
});
