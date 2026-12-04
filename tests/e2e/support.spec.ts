import { expect, test, type Page } from "@playwright/test";

/**
 * «رسائل المستخدمين» (المرحلة 2، 2026-12-02): العضو يكتب للإدارة ويتابع الرد، والإدارة ترد وتغلق.
 * ردود محاكاة.
 */
const member = {
  id: "m",
  name: "سارة",
  phone: "+966500000001",
  role: "customer",
};
const thread = (
  messages: { fromAdmin: boolean; body: string }[],
  status = "open",
) => ({
  id: "11111111-1111-4111-8111-111111111111",
  topic: "complaint",
  subject: "تأخر الرد",
  status,
  createdAt: "2026-12-02T08:00:00Z",
  updatedAt: "2026-12-02T09:00:00Z",
  userId: "m",
  userName: "سارة",
  userPhone: "+966500000001",
  messages: messages.map((m, i) => ({
    id: String(i),
    ...m,
    createdAt: `2026-12-02T0${8 + i}:00:00Z`,
  })),
});

async function as(page: Page, user: object) {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user, registrationOpen: true } }),
  );
}

test("a member writes to the administration and reads the reply", async ({
  page,
}, info) => {
  await as(page, member);
  const sent: unknown[] = [];
  let rows: object[] = [];
  await page.route("**/api/support", (r) => {
    if (r.request().method() === "POST") {
      sent.push(r.request().postDataJSON());
      rows = [{ ...thread([]), unread: 0 }];
      return r.fulfill({
        status: 201,
        json: thread([{ fromAdmin: false, body: "الأسرة لم ترد على طلبي" }]),
      });
    }
    return r.fulfill({ json: { rows, unread: 0 } });
  });
  await page.goto("/support/messages");
  await expect(
    page.getByRole("heading", { name: "رسائلي للإدارة" }),
  ).toBeVisible();
  await expect(page.getByText("لم ترسل رسائل بعد.")).toBeVisible();
  await page.getByRole("button", { name: "رسالة جديدة" }).click();
  await page.getByLabel("نوع الرسالة").selectOption({ label: "شكوى" });
  await page.getByLabel("العنوان").fill("تأخر الرد");
  await page.getByLabel("رسالتك").fill("الأسرة لم ترد على طلبي");
  await page.getByRole("button", { name: "إرسال", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("وصلت رسالتك للإدارة");
  expect(sent).toEqual([
    {
      topic: "complaint",
      subject: "تأخر الرد",
      body: "الأسرة لم ترد على طلبي",
    },
  ]);
  await expect(page.getByRole("list", { name: "تأخر الرد" })).toContainText(
    "الأسرة لم ترد على طلبي",
  );
  // رد الإدارة يظهر في المحادثة نفسها.
  await page.route("**/api/support/*", (r) =>
    r.fulfill({
      json: thread(
        [
          { fromAdmin: false, body: "الأسرة لم ترد على طلبي" },
          { fromAdmin: true, body: "تواصلنا مع الأسرة، وسترد اليوم" },
        ],
        "answered",
      ),
    }),
  );
  await page.goto("/support/messages?t=11111111-1111-4111-8111-111111111111");
  const chat = page.getByRole("list", { name: "تأخر الرد" });
  await expect(chat).toContainText("تواصلنا مع الأسرة، وسترد اليوم");
  await expect(chat).toContainText("الإدارة");
  await expect(page.getByText("تم الرد").first()).toBeVisible();
  await page.screenshot({
    path: `test-results/support-member-${info.project.name}.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("the administration answers a member's message and closes it", async ({
  page,
}, info) => {
  await as(page, {
    id: "a",
    name: "المدير",
    phone: "+966500000009",
    role: "admin",
  });
  await page.route("**/api/admin/producers/pending", (r) =>
    r.fulfill({ json: { count: 0 } }),
  );
  await page.route("**/api/admin/menu-layout", (r) =>
    r.fulfill({ json: { layout: null } }),
  );
  await page.route("**/api/admin/support?**", (r) =>
    r.fulfill({
      json: {
        counts: { open: 1, answered: 3, closed: 7 },
        rows: [
          {
            ...thread([]),
            unread: 1,
            lastBody: "الأسرة لم ترد على طلبي",
          },
        ],
      },
    }),
  );
  const posted: unknown[] = [];
  let current = thread([{ fromAdmin: false, body: "الأسرة لم ترد على طلبي" }]);
  await page.route("**/api/admin/support/*", (r) => {
    if (r.request().method() === "POST") {
      const b = r.request().postDataJSON();
      posted.push(b);
      current = b.body
        ? thread(
            [
              { fromAdmin: false, body: "الأسرة لم ترد على طلبي" },
              { fromAdmin: true, body: b.body },
            ],
            "answered",
          )
        : { ...current, status: b.status };
    }
    return r.fulfill({ json: current });
  });
  await page.goto("/admin/support");
  const list = page.getByRole("list", { name: "الرسائل" });
  await expect(list).toContainText("1 جديدة");
  await expect(
    page.getByRole("button", { name: "بانتظار الرد (1)" }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/support-admin-list-${info.project.name}.png`,
    fullPage: true,
  });
  await list.getByRole("button").first().click();
  await page
    .getByLabel("ردّ الإدارة (يصل العضو إشعار به)")
    .fill("تواصلنا مع الأسرة");
  await page.getByRole("button", { name: "إرسال الرد" }).click();
  await expect(page.getByRole("list", { name: "المحادثة" })).toContainText(
    "تواصلنا مع الأسرة",
  );
  await page.getByRole("button", { name: "إغلاق الرسالة" }).click();
  await expect(page.getByRole("button", { name: "إعادة فتحها" })).toBeVisible();
  expect(posted).toEqual([{ body: "تواصلنا مع الأسرة" }, { status: "closed" }]);
  await page.screenshot({
    path: `test-results/support-admin-thread-${info.project.name}.png`,
    fullPage: true,
  });
});
