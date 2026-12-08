import { test, expect, type Page } from "@playwright/test";

const id = "44444444-4444-4444-8444-444444444444";
// صورة PNG صغيرة حقيقية (2×2) تُعرض داخل الفقاعة.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
  "base64",
);

async function openThread(page: Page, uploads: string[]) {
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
  await page.route("**/api/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  await page.route(`**/api/conversations/${id}/image/*`, (r) =>
    r.fulfill({ body: png, contentType: "image/png" }),
  );
  await page.route(`**/api/conversations/${id}/image`, async (r) => {
    const req = r.request();
    const body = req.postDataBuffer() ?? Buffer.alloc(0);
    uploads.push(
      `${req.headers()["content-type"]?.split(";")[0]}|${/name="caption"\r\n\r\n([^\r]*)/.exec(body.toString("utf8"))?.[1] ?? ""}|${body.includes(Buffer.from([0xff, 0xd8, 0xff])) || body.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47]))}`,
    );
    return r.fulfill({
      status: 201,
      json: {
        id: "p2",
        body: "هذا الطبق",
        mine: true,
        createdAt: "2026-11-09T09:07:00.000Z",
        voiceMs: null,
        image: { width: 2, height: 2 },
      },
    });
  });
  await page.route(`**/api/conversations/${id}?**`, (r) =>
    r.fulfill({ json: thread() }),
  );
  await page.route(`**/api/conversations/${id}`, (r) =>
    r.fulfill({ json: thread() }),
  );
  await page.goto(`/messages?c=${id}`);
  return page.getByRole("region", { name: "المحادثة" });
}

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
    {
      id: "p1",
      body: "📷 صورة",
      mine: false,
      createdAt: "2026-11-09T09:05:00.000Z",
      voiceMs: null,
      image: { width: 1600, height: 1200 },
    },
    {
      id: "t1",
      body: "هذي صورة الجريش",
      mine: false,
      createdAt: "2026-11-09T09:06:00.000Z",
      voiceMs: null,
      image: null,
    },
  ],
});

test("images show inside the bubble, and the picker sends one with the typed caption", async ({
  page,
}) => {
  const uploads: string[] = [];
  const view = await openThread(page, uploads);
  const received = view.getByRole("img", { name: "صورة في المحادثة" });
  await expect(received).toHaveAttribute(
    "src",
    `/api/conversations/${id}/image/p1`,
  );
  await expect(received).toBeVisible();
  // الصورة بلا تعليق لا يتكرر تحتها «📷 صورة».
  await expect(view.getByText("📷 صورة")).toHaveCount(0);
  // الصورة لا تتجاوز عرض الفقاعة على الجوال.
  const box = await received.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width * 0.7);
  await expect(view.getByText("هذي صورة الجريش")).toBeVisible();

  // زر الصورة ظاهر مع الكتابة وبدونها، وما كُتب يُرسل تعليقًا.
  const attach = view.getByRole("button", { name: "إرفاق صورة" });
  await expect(attach).toBeVisible();
  await view.getByLabel("اكتب رسالة").fill("هذا الطبق");
  await expect(attach).toBeVisible();
  await view.getByTestId("chat-image-input").setInputFiles({
    name: "dish.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(
    view
      .getByRole("link")
      .filter({ has: page.locator('img[src$="/image/p2"]') }),
  ).toBeVisible();
  await expect(view.getByText("هذا الطبق")).toBeVisible();
  await expect(view.getByLabel("اكتب رسالة")).toHaveValue("");
  expect(uploads).toHaveLength(1);
  const [type, caption, real] = uploads[0].split("|");
  expect(type).toBe("multipart/form-data");
  expect(caption).toBe("هذا الطبق");
  expect(real).toBe("true");
});

test("a rejected image shows the server's message", async ({ page }) => {
  const view = await openThread(page, []);
  await page.route(`**/api/conversations/${id}/image`, (r) =>
    r.fulfill({
      status: 400,
      json: { error: "أرسل صورة JPEG أو PNG أو WebP" },
    }),
  );
  await view.getByTestId("chat-image-input").setInputFiles({
    name: "x.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(view.getByText("أرسل صورة JPEG أو PNG أو WebP")).toBeVisible();
});
