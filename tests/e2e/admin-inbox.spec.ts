import { expect, test, type Page } from "@playwright/test";

/**
 * «صندوق الإشعارات» في الإدارة (طلب المالك 2026-12-05): المصدر ومن اطّلع ومن عالج، وغير المعالَج بالأعلى ومميّز.
 * ردود محاكاة.
 */
const ids = {
  fresh: "44444444-4444-4444-8444-444444444441",
  seen: "44444444-4444-4444-8444-444444444442",
  done: "44444444-4444-4444-8444-444444444443",
};
const base = {
  body: "",
  url: "/admin/support?t=1",
  repeats: 1,
  createdAt: "2026-12-05T08:00:00Z",
  updatedAt: "2026-12-05T08:00:00Z",
  seenAt: null,
  seenBy: null,
  handledAt: null,
  handledBy: null,
  handledNote: "",
  archivedAt: null,
  archivedBy: null,
  direction: "in",
  actorName: null,
  partyName: null,
};
function rows(handledSeen: boolean) {
  return [
    {
      ...base,
      id: ids.fresh,
      source: "support",
      title: "رسالة جديدة من عضو",
      body: "الأسرة لم ترد على طلبي",
      repeats: 2,
      updatedAt: "2026-12-05T10:00:00Z",
    },
    ...(handledSeen
      ? []
      : [
          {
            ...base,
            id: ids.seen,
            source: "approvals",
            title: "أسرة تنتظر الاعتماد",
            body: "مطبخ أم محمد",
            url: "/admin/producers",
            seenAt: "2026-12-05T09:30:00Z",
            seenBy: "سارة",
          },
        ]),
    {
      ...base,
      id: ids.done,
      source: "moderation",
      title: "رسالة مشبوهة في محادثة",
      url: "/admin/moderation?tab=flags",
      seenAt: "2026-12-04T09:00:00Z",
      seenBy: "خالد",
      handledAt: "2026-12-04T09:05:00Z",
      handledBy: "خالد",
      handledNote: "نبّه المرسل",
    },
    ...(handledSeen
      ? [
          {
            ...base,
            id: ids.seen,
            source: "approvals",
            title: "أسرة تنتظر الاعتماد",
            body: "مطبخ أم محمد",
            url: "/admin/producers",
            seenAt: "2026-12-05T09:30:00Z",
            seenBy: "سارة",
            handledAt: "2026-12-05T11:00:00Z",
            handledBy: "المدير",
            handledNote: "اعتُمدت",
          },
        ]
      : []),
  ];
}

async function asAdmin(page: Page, open: () => number) {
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
  await page.route("**/api/admin/inbox/count", (r) =>
    r.fulfill({ json: { open: open() } }),
  );
}

test("the inbox shows the source, who saw and who handled each alert, with the open ones on top", async ({
  page,
}, info) => {
  let handled = false;
  await asAdmin(page, () => (handled ? 1 : 2));
  await page.route("**/api/admin/inbox?**", (r) =>
    r.fulfill({
      json: { rows: rows(handled), more: false, open: handled ? 1 : 2 },
    }),
  );
  const posted: unknown[] = [];
  await page.route(`**/api/admin/inbox/${ids.seen}`, (r) => {
    posted.push(r.request().postDataJSON());
    handled = true;
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/admin/inbox");
  // إشعارات جهاز المدير والإشعار التجريبي في صندوق الإدارة أيضًا (2026-12-09).
  await expect(
    page.getByTestId("device-push").getByRole("button", {
      name: "أرسل إشعارًا تجريبيًا",
    }),
  ).toBeVisible();
  // شارة القائمة بعدد غير المعالَج (على الجوال القائمة خلف ☰).
  const badge = (n: number) =>
    page.locator('a[href="/admin/inbox"]', { hasText: String(n) });
  await expect(badge(2)).toHaveCount(1);
  const list = page.getByRole("list", { name: "الإشعارات" });
  const cards = list.getByRole("listitem");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toHaveAttribute("data-unseen", "true");
  await expect(cards.nth(0)).toContainText("جديد");
  await expect(cards.nth(0)).toContainText("رسائل المستخدمين");
  await expect(cards.nth(0)).toContainText("لم يطّلع عليه أحد بعد");
  await expect(cards.nth(0)).toContainText("تكرر 2 مرات");
  await expect(cards.nth(1)).toContainText("بانتظار المعالجة");
  await expect(cards.nth(1)).toContainText("اطّلع عليه سارة");
  await expect(cards.nth(2)).toHaveAttribute("data-open", "false");
  await expect(cards.nth(2)).toContainText("عالجه خالد");
  await expect(cards.nth(2)).toContainText("نبّه المرسل");
  await page.screenshot({
    path: `test-results/admin-inbox-${info.project.name}.png`,
    fullPage: true,
  });
  await cards.nth(1).getByRole("button", { name: "تمت المعالجة" }).click();
  await page.getByLabel("ملاحظة (اختياري): ماذا تم؟").fill("اعتُمدت");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(cards.nth(2)).toContainText("عالجه المدير");
  await expect(badge(1)).toHaveCount(1);
  expect(posted).toEqual([{ action: "handled", note: "اعتُمدت" }]);
});

test("opening an alert records who saw it and goes to its source", async ({
  page,
}) => {
  await asAdmin(page, () => 1);
  await page.route("**/api/admin/inbox?**", (r) =>
    r.fulfill({
      json: { rows: rows(false).slice(0, 1), more: false, open: 1 },
    }),
  );
  const posted: unknown[] = [];
  await page.route(`**/api/admin/inbox/${ids.fresh}`, (r) => {
    posted.push(r.request().postDataJSON());
    return r.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/admin/support?**", (r) =>
    r.fulfill({
      json: { counts: { open: 0, answered: 0, closed: 0 }, rows: [] },
    }),
  );
  await page.route("**/api/admin/support/*", (r) =>
    r.fulfill({ status: 404, json: { error: "x" } }),
  );
  await page.goto("/admin/inbox");
  await page.getByRole("button", { name: "فتح المصدر" }).click();
  await expect(page).toHaveURL(/\/admin\/support\?t=1$/);
  expect(posted).toEqual([{ action: "seen" }]);
});

test("archiving hides an alert from the list and the archived filter shows it with who archived it (9.18.4.6)", async ({
  page,
}, info) => {
  let archived = false;
  await asAdmin(page, () => 1);
  await page.route("**/api/admin/inbox?**", (r) => {
    const status = new URL(r.request().url()).searchParams.get("status");
    const all = rows(false);
    const done = {
      ...all[2],
      archivedAt: "2026-12-06T09:00:00Z",
      archivedBy: "المدير",
    };
    const list =
      status === "archived"
        ? archived
          ? [done]
          : []
        : archived
          ? all.slice(0, 2)
          : all;
    return r.fulfill({ json: { rows: list, more: false, open: 2 } });
  });
  const posted: unknown[] = [];
  await page.route(`**/api/admin/inbox/${ids.done}`, (r) => {
    posted.push(r.request().postDataJSON());
    archived = true;
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/admin/inbox");
  const cards = page
    .getByRole("list", { name: "الإشعارات" })
    .getByRole("listitem");
  await expect(cards).toHaveCount(3);
  // لكل إشعار زر «أرشفة».
  await expect(cards.getByRole("button", { name: "أرشفة" })).toHaveCount(3);
  await page.screenshot({
    path: `test-results/admin-inbox-archive-${info.project.name}.png`,
    fullPage: true,
  });
  await cards.nth(2).getByRole("button", { name: "أرشفة" }).click();
  await expect(cards).toHaveCount(2);
  expect(posted).toEqual([{ action: "archive", note: "" }]);
  await page.getByLabel("الحالة").selectOption("archived");
  await expect(cards).toHaveCount(1);
  await expect(cards.nth(0)).toContainText("أرشفه المدير");
  await expect(
    cards.nth(0).getByRole("button", { name: "إلغاء الأرشفة" }),
  ).toHaveCount(1);
  await page.screenshot({
    path: `test-results/admin-inbox-archived-${info.project.name}.png`,
    fullPage: true,
  });
});

test("messages between the management and members show in both directions with who sent them and to whom (9.18.4.6)", async ({
  page,
}, info) => {
  await asAdmin(page, () => 1);
  const all = [
    {
      ...rows(false)[0],
      title: "رسالة جديدة من نورة",
      partyName: "نورة",
    },
    {
      ...rows(false)[0],
      id: "44444444-4444-4444-8444-444444444449",
      direction: "out",
      repeats: 1,
      updatedAt: "2026-12-06T08:00:00Z",
      title: "ردّ على: تأخر الطلب",
      body: "تواصلنا مع الأسرة وسيصلك الطلب اليوم",
      actorName: "سارة",
      partyName: "نورة",
      seenAt: "2026-12-06T08:00:00Z",
      seenBy: "سارة",
      handledAt: "2026-12-06T08:00:00Z",
      handledBy: "سارة",
      handledNote: "أُرسل",
    },
  ];
  const asked: string[] = [];
  await page.route("**/api/admin/inbox?**", (r) => {
    const dir = new URL(r.request().url()).searchParams.get("direction");
    asked.push(dir ?? "");
    return r.fulfill({
      json: {
        rows: all.filter((x) => dir === "all" || x.direction === dir),
        more: false,
        open: 1,
      },
    });
  });
  await page.goto("/admin/inbox");
  const cards = page
    .getByRole("list", { name: "الإشعارات" })
    .getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText("واردة");
  await expect(cards.nth(0)).toContainText("من نورة");
  await expect(cards.nth(1)).toContainText("صادرة");
  await expect(cards.nth(1)).toContainText("من سارة إلى نورة");
  // الصادرة للمرجعية: لا «تمت المعالجة» ولا «إعادة فتح»، وفيها «أرشفة».
  await expect(
    cards.nth(1).getByRole("button", { name: /تمت المعالجة|إعادة فتح/ }),
  ).toHaveCount(0);
  await expect(cards.nth(1).getByRole("button", { name: "أرشفة" })).toHaveCount(
    1,
  );
  await page.screenshot({
    path: `test-results/admin-inbox-both-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel("الاتجاه").selectOption("out");
  await expect(cards).toHaveCount(1);
  await expect(cards.nth(0)).toContainText("صادرة");
  expect(asked).toContain("out");
});
