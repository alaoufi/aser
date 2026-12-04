import { expect, test, type Page } from "@playwright/test";

/**
 * «مراقبة التقييمات والمحادثات» (المرحلة 2، 2026-12-04): الرسائل المشبوهة فقط وما حولها، وإخفاء التقييم بسبب.
 * ردود محاكاة.
 */
const flagId = "22222222-2222-4222-8222-222222222222";
const ratingId = "33333333-3333-4333-8333-333333333333";
const flag = (reviewed = false) => ({
  id: flagId,
  conversationId: "c",
  reasons: ["phone"],
  createdAt: "2026-12-04T08:00:00Z",
  reviewedAt: reviewed ? "2026-12-04T09:00:00Z" : null,
  decision: reviewed ? "warned" : null,
  note: "",
  body: "كلمني على 0551234567 أسهل",
  senderName: "سارة",
  senderPhone: "+966500000001",
  fromCustomer: true,
  customerName: "سارة",
  otherName: "مطبخ أم محمد",
  reviewedBy: reviewed ? "المدير" : null,
});
const rating = (hidden = false) => ({
  id: ratingId,
  kind: "family",
  stars: 1,
  comment: "تعليق مسيء",
  createdAt: "2026-12-03T08:00:00Z",
  hiddenAt: hidden ? "2026-12-04T10:00:00Z" : null,
  hiddenReason: hidden ? "تقييم مسيء" : "",
  hiddenBy: hidden ? "المدير" : null,
  raterName: "خالد",
  raterPhone: "+966500000002",
  targetName: "مطبخ أم محمد",
  familySlug: "um-mohammed",
});

async function asAdmin(page: Page) {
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
  await page.route("**/api/admin/moderation", (r) =>
    r.fulfill({ json: { flags: 1, low: 1, hidden: 0 } }),
  );
}

test("the administration reviews a flagged message with its surroundings and warns the sender", async ({
  page,
}, info) => {
  await asAdmin(page);
  let reviewed = false;
  await page.route("**/api/admin/moderation/flags?**", (r) =>
    r.fulfill({
      json: {
        rows:
          new URL(r.request().url()).searchParams.get("status") === "open" &&
          reviewed
            ? []
            : [flag(reviewed)],
      },
    }),
  );
  const posted: unknown[] = [];
  await page.route(`**/api/admin/moderation/flags/${flagId}`, (r) => {
    if (r.request().method() === "POST") {
      posted.push(r.request().postDataJSON());
      reviewed = true;
      return r.fulfill({ json: { ok: true } });
    }
    return r.fulfill({
      json: {
        messages: [
          {
            id: "m1",
            body: "السلام عليكم",
            createdAt: "2026-12-04T07:58:00Z",
            fromCustomer: true,
          },
          {
            id: "m2",
            body: "هلا والله",
            createdAt: "2026-12-04T07:59:00Z",
            fromCustomer: false,
          },
          {
            id: flagId,
            body: flag().body,
            createdAt: flag().createdAt,
            fromCustomer: true,
          },
        ],
      },
    });
  });
  await page.goto("/admin/moderation");
  await expect(
    page.getByRole("button", { name: "الرسائل المشبوهة (1)" }),
  ).toHaveAttribute("aria-pressed", "true");
  const list = page.getByRole("list", { name: "الرسائل المشبوهة" });
  await expect(list).toContainText("رقم جوال أو واتساب");
  await expect(list).toContainText("0551234567");
  await page.screenshot({
    path: `test-results/moderation-flags-${info.project.name}.png`,
    fullPage: true,
  });
  await list.getByRole("button", { name: "مراجعة" }).click();
  await expect(
    page.getByRole("list", { name: "ما حول الرسالة" }).getByRole("listitem"),
  ).toHaveCount(3);
  await page.screenshot({
    path: `test-results/moderation-context-${info.project.name}.png`,
    fullPage: true,
  });
  await page.getByLabel("ملاحظة (اختياري، تظهر للإدارة فقط)").fill("أول مرة");
  await page.getByRole("button", { name: "تنبيه المرسل" }).click();
  await expect(page.getByText("لا توجد رسائل مشبوهة هنا.")).toBeVisible();
  expect(posted).toEqual([{ decision: "warned", note: "أول مرة" }]);
});

test("the administration hides an abusive rating with a reason and restores it", async ({
  page,
}, info) => {
  await asAdmin(page);
  let hidden = false;
  await page.route("**/api/admin/moderation/ratings?**", (r) =>
    r.fulfill({ json: { rows: [rating(hidden)], more: false } }),
  );
  const posted: unknown[] = [];
  await page.route(`**/api/admin/moderation/ratings/${ratingId}`, (r) => {
    const b = r.request().postDataJSON();
    posted.push(b);
    hidden = b.hidden;
    return r.fulfill({ json: { ok: true } });
  });
  await page.goto("/admin/moderation?tab=ratings");
  const list = page.getByRole("list", { name: "التقييمات" });
  await expect(list).toContainText("تعليق مسيء");
  await expect(list.getByRole("img", { name: "1 من 5" })).toBeVisible();
  await list.getByRole("button", { name: "إخفاء…" }).click();
  await page.getByLabel("سبب الإخفاء (يظهر للإدارة فقط)").fill("تقييم مسيء");
  await page.getByRole("button", { name: "إخفاء التقييم" }).click();
  await expect(list).toContainText("مخفي: تقييم مسيء");
  await page.screenshot({
    path: `test-results/moderation-ratings-${info.project.name}.png`,
    fullPage: true,
  });
  await list.getByRole("button", { name: "إرجاع التقييم" }).click();
  await expect(list.getByRole("button", { name: "إخفاء…" })).toBeVisible();
  expect(posted).toEqual([
    { hidden: true, reason: "تقييم مسيء" },
    { hidden: false, reason: "" },
  ]);
});

test("the moderation rules turn a check off and save the word list", async ({
  page,
}) => {
  await asAdmin(page);
  const saved: unknown[] = [];
  await page.route("**/api/admin/moderation/settings", (r) => {
    if (r.request().method() === "PUT") {
      const b = r.request().postDataJSON();
      saved.push(b);
      return r.fulfill({ json: b });
    }
    return r.fulfill({
      json: {
        rules: { phone: true, link: true, bank: true, abuse: true },
        words: ["كلمة1", "كلمة2"],
      },
    });
  });
  await page.goto("/admin/moderation?tab=rules");
  await page.getByLabel("رابط أو حساب تواصل").uncheck();
  await page.getByLabel(/الألفاظ المسيئة/).fill("كلمة1\nكلمة2\nكلمة3");
  await page.getByRole("button", { name: "حفظ القواعد" }).click();
  await expect(page.getByRole("status")).toContainText("حُفظت القواعد");
  expect(saved).toEqual([
    {
      rules: { phone: true, link: false, bank: true, abuse: true },
      words: ["كلمة1", "كلمة2", "كلمة3"],
    },
  ]);
});
