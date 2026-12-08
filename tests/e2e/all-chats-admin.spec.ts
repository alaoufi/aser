import { expect, test, type Page } from "@playwright/test";

/**
 * الإدارة ← «كل المحادثات» (قرار المالك 2026-12-08): البحث، وفتح المحادثة بنصها وصوتها وصورها.
 * ردود محاكاة.
 */
const chatId = "55555555-5555-4555-8555-555555555555";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
  "base64",
);

async function asManager(page: Page, permissions: string[]) {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "a",
          name: "المراقب",
          phone: "+966500000009",
          role: "customer",
          permissions,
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

test("the monitor searches every chat and opens its text, voice and images", async ({
  page,
}) => {
  await asManager(page, ["chats"]);
  const queries: string[] = [];
  let opened = 0;
  await page.route("**/api/admin/chats?**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") ?? "";
    queries.push(q);
    return r.fulfill({
      json: {
        chats:
          q && !"أم محمد".includes(q)
            ? []
            : [
                {
                  id: chatId,
                  customerName: "سارة",
                  otherName: "مطبخ أم محمد",
                  courier: false,
                  lastAt: "2026-12-08T09:00:00Z",
                  messages: 3,
                  voices: 1,
                  images: 1,
                  deleted: false,
                },
              ],
      },
    });
  });
  await page.route(`**/api/admin/chats/${chatId}`, (r) => {
    opened++;
    return r.fulfill({
      json: {
        messages: [
          {
            id: "m1",
            body: "السلام عليكم",
            createdAt: "2026-12-08T08:00:00Z",
            sender: "سارة",
            customer: true,
            voiceMs: null,
            image: false,
          },
          {
            id: "m2",
            body: "🎤 رسالة صوتية (0:03)",
            createdAt: "2026-12-08T08:01:00Z",
            sender: "مطبخ أم محمد",
            customer: false,
            voiceMs: 3000,
            image: false,
          },
          {
            id: "m3",
            body: "هذا الطبق",
            createdAt: "2026-12-08T08:02:00Z",
            sender: "مطبخ أم محمد",
            customer: false,
            voiceMs: null,
            image: true,
          },
        ],
      },
    });
  });
  await page.route("**/api/admin/conversations/image/m3", (r) =>
    r.fulfill({ body: png, contentType: "image/png" }),
  );
  await page.goto("/admin/chats");
  const view = page.getByRole("region", { name: "كل المحادثات" });
  await expect(view.getByText(/يُسجَّل باسمك في «سجل النشاطات»/)).toBeVisible();
  await expect(
    view.getByRole("heading", { name: "مطبخ أم محمد ↔ سارة" }),
  ).toBeVisible();
  await expect(view.getByText("3 رسالة · 1 صوت · 1 صورة")).toBeVisible();

  await view.getByLabel("ابحث باسم العضو أو الأسرة أو المندوب").fill("خالد");
  await expect(view.getByText("لا توجد محادثات.")).toBeVisible();
  await view.getByLabel("ابحث باسم العضو أو الأسرة أو المندوب").fill("أم محمد");
  await expect(
    view.getByRole("heading", { name: "مطبخ أم محمد ↔ سارة" }),
  ).toBeVisible();
  // البحث ينتظر توقف الكتابة فلا يرسل طلبًا لكل حرف.
  expect(queries.length).toBeLessThanOrEqual(4);

  await view.getByRole("button", { name: "عرض المحادثة" }).click();
  const transcript = view.getByRole("list", { name: "مطبخ أم محمد ↔ سارة" });
  await expect(transcript.getByText("السلام عليكم")).toBeVisible();
  await expect(transcript.locator("audio")).toHaveAttribute(
    "src",
    "/api/admin/conversations/voice/m2",
  );
  const image = transcript.getByRole("img", { name: "صورة" });
  await expect(image).toHaveAttribute(
    "src",
    "/api/admin/conversations/image/m3",
  );
  await expect(image).toBeVisible();
  await expect(transcript.getByText("هذا الطبق")).toBeVisible();
  // الإخفاء ثم العرض لا يعيد الطلب (ولا يكرر تسجيل الاطلاع).
  await view.getByRole("button", { name: "إخفاء المحادثة" }).click();
  await view.getByRole("button", { name: "عرض المحادثة" }).click();
  await expect(transcript.getByText("السلام عليكم")).toBeVisible();
  expect(opened).toBe(1);
});

test("a manager without the chats permission does not see the page", async ({
  page,
}) => {
  await asManager(page, ["deleted-chats"]);
  await page.route("**/api/admin/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  await page.goto("/admin/chats");
  await expect(page.getByRole("region", { name: "كل المحادثات" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "كل المحادثات" })).toHaveCount(0);
});
