import { test, expect } from "@playwright/test";

/**
 * جرس «الإشعارات» (2026-11-27) وترتيبه في رأس الجوال (ملاحظة المالك 2026-11-28):
 * ☰ في طرف، والجرس بجانبه، والشعار آخر الرأس في الطرف المقابل.
 */
test("the bell lists notifications and keeps the logo at the far end of the mobile header", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "c1",
          name: "عبدالله",
          phone: "+966500000001",
          role: "customer",
        },
        registrationOpen: true,
      },
    }),
  );
  let read: unknown;
  await page.route("**/api/notifications", (r) => {
    if (r.request().method() === "POST") {
      read = r.request().postDataJSON();
      return r.fulfill({ json: { items: [], unread: 0 } });
    }
    return r.fulfill({
      json: {
        unread: 2,
        items: [
          {
            id: "00000000-0000-4000-8000-000000000031",
            title: "رسالة جديدة من شعبيات الأولين",
            body: "طلبك جاهز",
            url: "/messages",
            createdAt: new Date().toISOString(),
            read: false,
          },
        ],
      },
    });
  });
  await page.goto("/");
  const bell = page.locator(".site-header > .notif-bell");
  await expect(bell.locator("summary")).toHaveAccessibleName(
    "الإشعارات، 2 غير مقروء",
  );
  if ((page.viewportSize()?.width ?? 1280) <= 850) {
    const box = async (sel: string) =>
      (await page.locator(sel).first().boundingBox())!;
    const menu = await box(".site-header > .mobile-nav");
    const ring = await box(".site-header > .notif-bell");
    const logo = await box(".site-header .brand-logo, .site-header .brand img");
    // ☰ أقصى اليمين، ثم الجرس، والشعار أقصى اليسار.
    expect(menu.x).toBeGreaterThan(ring.x);
    expect(ring.x).toBeGreaterThan(logo.x);
    expect(logo.x).toBeLessThan(40);
  }
  await bell.locator("summary").click();
  const panel = page.getByRole("dialog", { name: "الإشعارات" });
  await expect(panel).toContainText("رسالة جديدة من شعبيات الأولين");
  await panel.getByRole("button", { name: "تعليم الكل مقروءًا" }).click();
  await expect.poll(() => read).toEqual({ read: "all" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

/**
 * ملاحظة المالك 2026-11-29: رقم على أيقونة التطبيق لا يختفي مع أن كل الإشعارات مقروءة.
 * تطبيق أندرويد يعرض عدد إشعارات الشريط؛ فبقراءة الكل تُزال إشعارات الشريط، وما دام هناك غير مقروء تبقى.
 */
test("reading every notification clears them from the phone tray (the app icon number)", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __closed: number };
    w.__closed = 0;
    const fake = {
      getNotifications: async () => [
        { close: () => w.__closed++ },
        { close: () => w.__closed++ },
      ],
    };
    Object.defineProperty(ServiceWorkerContainer.prototype, "getRegistration", {
      value: async () => fake,
    });
  });
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "c1",
          name: "عبدالله",
          phone: "+966500000001",
          role: "customer",
        },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/notifications", (r) =>
    r.request().method() === "POST"
      ? r.fulfill({ json: { items: [], unread: 0 } })
      : r.fulfill({
          json: {
            unread: 1,
            items: [
              {
                id: "00000000-0000-4000-8000-000000000032",
                title: "طلب جديد",
                body: "",
                url: "/",
                createdAt: new Date().toISOString(),
                read: false,
              },
            ],
          },
        }),
  );
  await page.goto("/");
  const bell = page.locator(".site-header > .notif-bell");
  await expect(bell.locator("summary")).toHaveAccessibleName(
    "الإشعارات، 1 غير مقروء",
  );
  // غير المقروء باقٍ: لا يُزال شيء من الشريط.
  expect(
    await page.evaluate(
      () => (window as unknown as { __closed: number }).__closed,
    ),
  ).toBe(0);
  await bell.locator("summary").click();
  await page
    .getByRole("dialog", { name: "الإشعارات" })
    .getByRole("button", { name: "تعليم الكل مقروءًا" })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __closed: number }).__closed),
    )
    .toBe(2);
});

/**
 * «صندوق الإشعارات» للعضو (طلب المالك 2026-12-06): رابط في القائمة وأسفل الجرس، وفيه كل الإشعارات
 * وغير المقروء مميّز، و«إشعارات أقدم» للصفحة التالية، وفتح الإشعار يعلّمه مقروءًا.
 */
test("the member notifications box lists every notification and is linked from the menu and the bell", async ({
  page,
}, info) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "c1",
          name: "عبدالله",
          phone: "+966500000001",
          role: "customer",
        },
        registrationOpen: true,
      },
    }),
  );
  const at = (m: number) => new Date(Date.now() - m * 60000).toISOString();
  const item = (i: number, read: boolean) => ({
    id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
    title: i === 0 ? "ردّت الإدارة على رسالتك" : `طلبك رقم ${i} جاهز`,
    body: i === 0 ? "تأخر الطلب: تواصلنا مع الأسرة" : "",
    url: "/orders",
    createdAt: at(i * 30),
    read,
  });
  const posted: unknown[] = [];
  await page.route("**/api/notifications", (r) => {
    if (r.request().method() === "POST") {
      posted.push(r.request().postDataJSON());
      return r.fulfill({ json: { items: [], unread: 0, total: 6 } });
    }
    return r.fulfill({
      json: {
        unread: 1,
        total: 6,
        items: [item(0, false), item(1, true), item(2, true), item(3, true)],
      },
    });
  });
  await page.route("**/api/notifications/box**", (r) => {
    const before = new URL(r.request().url()).searchParams.get("before");
    return r.fulfill({
      json: before
        ? { items: [item(5, true)], more: false }
        : {
            items: [0, 1, 2, 3, 4].map((i) => item(i, i > 0)),
            more: true,
          },
    });
  });
  await page.route("**/api/orders**", (r) => r.fulfill({ json: [] }));
  await page.goto("/");
  // الجرس: رابط الصندوق أسفله.
  await page.locator(".site-header > .notif-bell summary").click();
  const panel = page.getByRole("dialog", { name: "الإشعارات" });
  await expect(panel.getByRole("listitem")).toHaveCount(4);
  await panel.getByRole("link", { name: "كل الإشعارات في الصندوق ←" }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  const list = page.getByRole("list", { name: "صندوق الإشعارات" });
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await expect(list.locator("a").first()).toHaveAttribute(
    "data-unread",
    "true",
  );
  await expect(list.locator("a").nth(1)).toHaveAttribute(
    "data-unread",
    "false",
  );
  await page.getByRole("button", { name: "إشعارات أقدم" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(6);
  await page
    .getByRole("heading", { name: "صندوق الإشعارات" })
    .scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "إشعارات أقدم" })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: `test-results/member-box-${info.project.name}.png`,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await list.locator("a").first().click();
  await expect
    .poll(() => posted)
    .toContainEqual({
      read: "00000000-0000-4000-8000-000000000100",
    });
  // القائمة الجانبية (☰ في الجوال والتابلت): رابط «صندوق الإشعارات». وفي الكمبيوتر رابطه أسفل الجرس.
  await page.goto("/");
  if ((page.viewportSize()?.width ?? 1280) > 850) return;
  await page.locator(".site-header > .mobile-nav > summary").click();
  await expect(
    page.getByRole("navigation", { name: "التنقل للجوال" }).getByRole("link", {
      name: "صندوق الإشعارات",
    }),
  ).toHaveAttribute("href", "/notifications");
  await page.locator(".site-header > .notif-bell summary").click();
  await page.screenshot({
    path: `test-results/member-bell-${info.project.name}.png`,
  });
});
