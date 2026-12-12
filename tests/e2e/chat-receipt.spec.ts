import { test, expect, type Page } from "@playwright/test";

/** السند في المحادثة (طلب المالك 2026-12-12): رفع صورة أو PDF، وبطاقة بزر تحميل. ردود محاكاة. */
const id = "77777777-7777-4777-8777-777777777777";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
  "base64",
);

async function open(page: Page, uploads: string[]) {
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
  await page.route(`**/api/conversations/${id}/receipt/*`, (r) =>
    r.fulfill({ body: png, contentType: "image/png" }),
  );
  await page.route(`**/api/conversations/${id}/receipt`, (r) => {
    const body = r.request().postDataBuffer() ?? Buffer.alloc(0);
    uploads.push(
      `${/filename="([^"]+)"/.exec(body.toString("utf8"))?.[1]}|${body.includes(Buffer.from("%PDF-"))}`,
    );
    return r.fulfill({
      status: 201,
      json: {
        id: "r2",
        body: "🧾 سند",
        mine: true,
        createdAt: "2026-12-12T09:07:00.000Z",
        voiceMs: null,
        image: null,
        receipt: {
          mime: "application/pdf",
          name: "transfer.pdf",
          size: 2048,
          width: null,
          height: null,
        },
      },
    });
  });
  const thread = {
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
        id: "r1",
        body: "فاتورة الطلب",
        mine: false,
        createdAt: "2026-12-12T09:05:00.000Z",
        voiceMs: null,
        image: null,
        receipt: {
          mime: "image/png",
          name: "فاتورة.png",
          size: 1536000,
          width: 1200,
          height: 1600,
        },
      },
    ],
  };
  await page.route(`**/api/conversations/${id}?**`, (r) =>
    r.fulfill({ json: thread }),
  );
  await page.route(`**/api/conversations/${id}`, (r) =>
    r.fulfill({ json: thread }),
  );
  await page.goto(`/messages?c=${id}`);
  return page.getByRole("region", { name: "المحادثة" });
}

test("a receipt shows as a card with its image and a download button, and both PDF and images upload", async ({
  page,
}, info) => {
  const uploads: string[] = [];
  const view = await open(page, uploads);
  const card = view.getByTestId("chat-receipt").first();
  await expect(card).toContainText("سند");
  await expect(card.getByRole("img", { name: "فاتورة.png" })).toHaveAttribute(
    "src",
    `/api/conversations/${id}/receipt/r1`,
  );
  const download = card.getByRole("link", { name: /تحميل السند/ });
  await expect(download).toHaveAttribute(
    "href",
    `/api/conversations/${id}/receipt/r1?download=1`,
  );
  await expect(download).toContainText("1.5 م.ب");
  await expect(card).toContainText("فاتورة الطلب");
  // زر «رفع السند» بجانب زر الصورة، والملف يُرفع كما هو.
  await expect(view.getByRole("button", { name: "رفع السند" })).toBeVisible();
  await view.getByTestId("chat-receipt-input").setInputFiles({
    name: "transfer.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(300, 32)]),
  });
  const sent = view.getByTestId("chat-receipt").nth(1);
  await expect(sent).toContainText("transfer.pdf");
  await expect(sent).toContainText("2 ك.ب");
  expect(uploads).toEqual(["transfer.pdf|true"]);
  // الجوال: الخانة لا تضيق عن الكتابة بزرّي المرفقات والميكروفون.
  const input = await view.getByLabel("اكتب رسالة").boundingBox();
  expect(input!.width).toBeGreaterThan(120);
  await page.screenshot({
    path: `/tmp/claude-0/s/075405664800/scratchpad/receipt-${info.project.name}.png`,
  });
});
