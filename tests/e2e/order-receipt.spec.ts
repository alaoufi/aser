import { expect, test, type Page } from "@playwright/test";

/**
 * «هل استلمت طلبك؟» ثم «قيّم طلبك» (قرار المالك 2026-11-29). الواجهة وحدها بردود محاكاة، فلا
 * كتابة في أي قاعدة. والخادم يختبره tests/chat-orders.test.ts.
 */
const customer = {
  id: "rc",
  name: "عميل",
  phone: "+966500000091",
  role: "customer",
};
const pending = {
  orderId: "11111111-1111-4111-8111-111111111111",
  conversationId: "22222222-2222-4222-8222-222222222222",
  productName: "جريش",
  otherName: "مطبخ أم سعد",
  side: "customer",
  confirmedAt: null as string | null,
  snoozed: false,
  rate: [
    { kind: "family", target: "33333333-3333-4333-8333-333333333333" },
    { kind: "product", target: "44444444-4444-4444-8444-444444444444" },
  ],
};

async function mock(page: Page) {
  const sent: { receipts: unknown[]; ratings: unknown[] } = {
    receipts: [],
    ratings: [],
  };
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user: customer, registrationOpen: true } }),
  );
  // «لم أستلمه بعد» يؤجل السؤال: الخادم يعيده بعدها snoozed حتى الغد.
  let snoozed = false;
  await page.route("**/api/me/receipts", (r) => {
    if (r.request().method() === "POST") {
      const body = r.request().postDataJSON();
      sent.receipts.push(body);
      snoozed = !body.done;
      return r.fulfill({
        json: {
          ...pending,
          snoozed,
          confirmedAt: body.done ? new Date().toISOString() : null,
        },
      });
    }
    return r.fulfill({ json: { items: [{ ...pending, snoozed }] } });
  });
  await page.route("**/api/ratings**", (r) => {
    if (r.request().method() === "PUT") {
      sent.ratings.push(r.request().postDataJSON());
      return r.fulfill({ json: { average: 3, count: 1 } });
    }
    return r.fulfill({
      json: {
        average: null,
        count: 0,
        mine: null,
        canRate: true,
        oath: "أقسم أني تعاملت فعلًا",
      },
    });
  });
  return sent;
}

test("done → rate below 5 asks what went wrong → saved for family and product", async ({
  page,
}, info) => {
  const sent = await mock(page);
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "هل استلمت طلبك؟" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("جريش · مطبخ أم سعد");
  await page.screenshot({
    path: `test-results/receipt-ask-${info.project.name}.png`,
  });
  await dialog.getByRole("button", { name: "نعم، استلمته" }).click();
  const rateBox = page.getByRole("dialog", { name: "قيّم طلبك" });
  await expect(rateBox).toBeVisible();
  // 5 نجوم: «ما الذي أعجبك؟» اختياري. وأقل: «ما الذي لم يعجبك؟» وهو مطلوب.
  await rateBox.locator("label").filter({ hasText: "5 / 5" }).click();
  const good = rateBox.getByRole("textbox", { name: "ما الذي أعجبك؟" });
  await expect(good).toBeVisible();
  await expect(good).not.toHaveAttribute("required", "");
  await rateBox.locator("label").filter({ hasText: "3 / 5" }).click();
  const why = rateBox.getByRole("textbox", { name: "ما الذي لم يعجبك؟" });
  await expect(why).toBeVisible();
  await rateBox.getByRole("checkbox").check();
  await page.screenshot({
    path: `test-results/receipt-rate-${info.project.name}.png`,
  });
  await rateBox.getByRole("button", { name: "إرسال التقييم" }).click();
  // الحقل مطلوب: لا إرسال قبل كتابة السبب.
  expect(sent.ratings).toHaveLength(0);
  await why.fill("تأخر التسليم");
  await rateBox.getByRole("button", { name: "إرسال التقييم" }).click();
  await expect(page.getByRole("status")).toContainText("شكرًا لتقييمك");
  expect(sent.receipts).toEqual([{ orderId: pending.orderId, done: true }]);
  expect(sent.ratings).toEqual([
    {
      kind: "family",
      target: pending.rate[0].target,
      stars: 3,
      comment: "تأخر التسليم",
      oath: true,
    },
    {
      kind: "product",
      target: pending.rate[1].target,
      stars: 3,
      comment: "تأخر التسليم",
      oath: true,
    },
  ]);
  await expect(rateBox).toBeHidden();
});

test("not yet postpones the question to tomorrow and tells the other side", async ({
  page,
}) => {
  const sent = await mock(page);
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "هل استلمت طلبك؟" });
  await dialog.getByRole("button", { name: "لم أستلمه بعد" }).click();
  await expect(page.getByRole("status")).toContainText("سنذكّرك غدًا");
  expect(sent.receipts).toEqual([{ orderId: pending.orderId, done: false }]);
  await expect(dialog).toBeHidden();
  // مؤجل إلى الغد: لا يعود في الصفحات التالية.
  await page.goto("/guide");
  await page.waitForTimeout(800);
  await expect(
    page.getByRole("dialog", { name: "هل استلمت طلبك؟" }),
  ).toHaveCount(0);
});

test("five stars opens «what did you like?», optional, and saves the praise", async ({
  page,
}) => {
  const sent = await mock(page);
  await page.goto("/");
  await page
    .getByRole("dialog", { name: "هل استلمت طلبك؟" })
    .getByRole("button", { name: "نعم، استلمته" })
    .click();
  const rateBox = page.getByRole("dialog", { name: "قيّم طلبك" });
  await rateBox.locator("label").filter({ hasText: "5 / 5" }).click();
  await rateBox
    .getByRole("textbox", { name: "ما الذي أعجبك؟" })
    .fill("الطعم ممتاز والتغليف نظيف");
  await rateBox.getByRole("checkbox").check();
  await rateBox.getByRole("button", { name: "إرسال التقييم" }).click();
  await expect(page.getByRole("status")).toContainText("شكرًا لتقييمك");
  expect(sent.ratings).toEqual(
    pending.rate.map((r) => ({
      kind: r.kind,
      target: r.target,
      stars: 5,
      comment: "الطعم ممتاز والتغليف نظيف",
      oath: true,
    })),
  );
});
