import { test, expect, type Page } from "@playwright/test";
import { autoConfirm } from "./confirm";

/**
 * مراسلة الأعضاء والأسر من الإدارة (طلب المالك 2026-12-18): الفئة، والجميع أو محددون بالبحث، والعنوان
 * والنص والصورة والرابط؛ والمستلم يفتح الرسالة في صفحتها بالصورة والرابط.
 */
async function as(page: Page, role: string, permissions: string[] = []) {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "a",
          name: "المدير",
          phone: "+966500000009",
          role,
          permissions,
        },
        registrationOpen: true,
      },
    }),
  );
}

test("a manager sends a message to chosen members with an image and a link", async ({
  page,
}) => {
  await as(page, "admin");
  await page.route("**/api/admin/producers/pending", (r) =>
    r.fulfill({ json: { count: 0 } }),
  );
  const people = [
    {
      id: "11111111-1111-4111-8111-111111111111",
      name: "نورة",
      family: null,
      kind: "member",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "عضو جديد",
      family: "أكلات نجدية",
      kind: "family",
    },
  ];
  const asked: string[] = [];
  await page.route("**/api/admin/messages/recipients**", (r) => {
    const u = new URL(r.request().url());
    asked.push(`${u.searchParams.get("audience")}|${u.searchParams.get("q")}`);
    const audience = u.searchParams.get("audience");
    const items = people.filter(
      (p) =>
        audience === "both" ||
        (audience === "families") === (p.kind === "family"),
    );
    return r.fulfill({ json: { items, total: items.length * 10 } });
  });
  let posted: { data: Record<string, unknown>; image: boolean } | null = null;
  const sent: unknown[] = [];
  await page.route("**/api/admin/messages", async (r) => {
    if (r.request().method() === "POST") {
      const raw = r.request().postDataBuffer()!.toString("latin1");
      const data = JSON.parse(
        Buffer.from(
          raw.split('name="data"')[1].split("\r\n\r\n")[1].split("\r\n--")[0],
          "latin1",
        ).toString("utf8"),
      );
      posted = { data, image: raw.includes('name="image"') };
      sent.push({
        id: "33333333-3333-4333-8333-333333333333",
        title: data.title,
        body: data.body,
        link: data.link,
        image: true,
        audience: data.audience,
        target: data.target,
        createdAt: "2026-12-18T10:00:00Z",
        recipients: 1,
        reads: 0,
      });
      return r.fulfill({ status: 201, json: { id: "x", recipients: 1 } });
    }
    return r.fulfill({ json: sent });
  });
  await autoConfirm(page);
  await page.goto("/admin/messages");
  await expect(
    page.getByRole("heading", { name: "مراسلة الأعضاء والأسر", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("لم تُرسل رسالة بعد.")).toBeVisible();
  // الافتراضي: الأعضاء والأسر، للجميع.
  await expect(page.getByRole("radio", { name: "الجميع (20)" })).toBeChecked();
  // الأسرة باسمها المعلن وحده، بلا الاسم المؤقت «عضو جديد» (قرار المالك 2026-12-18).
  await page.getByRole("radio", { name: "أشخاص محددون" }).check();
  await expect(
    page.getByRole("checkbox", {
      name: "أكلات نجدية — أسرة",
    }),
  ).toBeVisible();
  await expect(page.getByText("عضو جديد")).toHaveCount(0);
  await expect(page.getByText("أم سالم")).toHaveCount(0);
  await page.getByRole("radio", { name: /^الجميع/ }).check();
  await page.getByLabel("الفئة").selectOption("members");
  await expect(page.getByRole("radio", { name: "الجميع (10)" })).toBeVisible();
  await page.getByRole("radio", { name: "أشخاص محددون" }).check();
  const send = page.getByRole("button", { name: /^إرسال إلى/ });
  await expect(send).toBeDisabled();
  await page.getByLabel("ابحث بالاسم أو اسم الأسرة أو الجوال").fill("نو");
  await expect.poll(() => asked.at(-1)).toBe("members|نو");
  await page.getByRole("checkbox", { name: "نورة — عضو" }).check();
  await expect(page.getByText(/^المختارون \(1\)/)).toContainText("نورة");
  // كل عنوان فوق حقله، ونص الرسالة بعرض النموذج وواسع (ملاحظة المالك 2026-12-18).
  const form = await page
    .getByRole("form", { name: "رسالة جديدة" })
    .boundingBox();
  for (const name of ["عنوان الرسالة", "نص الرسالة"]) {
    const field = await page.getByLabel(name).boundingBox();
    const label = await page
      .locator("label", { hasText: name })
      .first()
      .boundingBox();
    expect(field!.y).toBeGreaterThan(label!.y + 10);
    expect(field!.width).toBeGreaterThan(form!.width * 0.85);
  }
  expect(
    (await page.getByLabel("نص الرسالة").boundingBox())!.height,
  ).toBeGreaterThan(180);
  await page.getByLabel("عنوان الرسالة").fill("عرض الأسبوع");
  await page.getByLabel("نص الرسالة").fill("أسر جديدة انضمت هذا الأسبوع");
  await page.getByLabel(/^صورة/).setInputFiles({
    name: "a.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  // قائمة صفحات الموقع تملأ خانة الرابط، ويمكن الكتابة فيها بعدها.
  await page
    .getByLabel("اختر صفحة من الموقع للرابط")
    .selectOption({ label: "مكتبة أكلات جدتنا" });
  await expect(page.getByLabel(/^رابط/)).toHaveValue(
    "https://jdtna.sa/recipes",
  );
  await page.getByLabel(/^رابط/).fill("https://jdtna.sa/producers");
  await page
    .getByLabel("اختر صفحة من الموقع للرابط")
    .selectOption({ label: "الأسر المنتجة" });
  await expect(send).toHaveText("إرسال إلى 1");
  await send.click();
  await expect(page.getByRole("status")).toContainText(
    "✓ تم الإرسال بنجاح إلى 1.",
  );
  await expect(page.getByRole("status").first()).toBeInViewport();
  // لا «تم الحفظ» العامة مع الإرسال.
  await expect(page.getByText("تم الحفظ", { exact: true })).toHaveCount(0);
  expect(posted).toEqual({
    data: {
      title: "عرض الأسبوع",
      body: "أسر جديدة انضمت هذا الأسبوع",
      link: "https://jdtna.sa/producers",
      audience: "members",
      target: "selected",
      ids: ["11111111-1111-4111-8111-111111111111"],
    },
    image: true,
  });
  // النموذج يُفرّغ، والرسالة في «الرسائل المرسلة».
  await expect(page.getByLabel("عنوان الرسالة")).toHaveValue("");
  const list = page.getByRole("list", { name: "الرسائل المرسلة" });
  await expect(list).toContainText("عرض الأسبوع");
  await expect(list).toContainText("وصلت 1");
  // لا يظهر اسم المرسل، والرابط الاختياري ظاهر (ملاحظة المالك 2026-12-18).
  await expect(list).not.toContainText("المدير");
  await expect(
    list.getByRole("link", { name: "https://jdtna.sa/producers" }),
  ).toHaveAttribute("href", "https://jdtna.sa/producers");
  // «عرض» يفتح الرسالة كما تصل في الصفحة نفسها: الصورة والنص والروابط تعمل.
  await page.route("**/api/admin/messages/*/image", (r) =>
    r.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await list.getByRole("button", { name: "عرض الرسالة كما تصل" }).click();
  await expect(list.locator("img")).toBeVisible();
  await expect(
    list.getByRole("link", { name: "فتح الرابط ↗" }),
  ).toHaveAttribute("href", "https://jdtna.sa/producers");
  await expect(page).toHaveURL(/\/admin\/messages$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("a recipient opens the message page with its image and link", async ({
  page,
}) => {
  await as(page, "customer");
  await page.route("**/api/notifications/messages/*", (r) =>
    r.fulfill({
      json: {
        id: "33333333-3333-4333-8333-333333333333",
        title: "عرض الأسبوع",
        body: "أسر جديدة انضمت\nزوروا المكتبة https://jdtna.sa/recipes.",
        link: "https://jdtna.sa/producers",
        image:
          "/api/notifications/messages/33333333-3333-4333-8333-333333333333/image",
        createdAt: "2026-12-18T10:00:00Z",
      },
    }),
  );
  await page.route("**/api/notifications/messages/*/image", (r) =>
    r.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await page.goto("/notifications/m/33333333-3333-4333-8333-333333333333");
  await expect(
    page.getByRole("heading", { name: "عرض الأسبوع", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("رسالة من إدارة أكلات جدتنا")).toBeVisible();
  await expect(page.getByText("18 ديسمبر 2026")).toBeVisible();
  await expect(page.locator("article img")).toBeVisible();
  // الرابط المكتوب داخل النص رابط يُضغط، بلا النقطة بعده.
  await expect(
    page.getByRole("link", { name: "https://jdtna.sa/recipes", exact: true }),
  ).toHaveAttribute("href", "https://jdtna.sa/recipes");
  const link = page.getByRole("link", { name: "فتح الرابط ↗" });
  await expect(link).toHaveAttribute("href", "https://jdtna.sa/producers");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(
    page.getByRole("link", { name: "← كل الإشعارات" }),
  ).toHaveAttribute("href", "/notifications");
});

test("an unread admin message pops up on any page until it is read, and «later» hides it for this visit", async ({
  page,
}) => {
  await as(page, "customer");
  let read = false;
  await page.route("**/api/notifications/messages/unread", (r) =>
    r.fulfill({
      json: {
        message: read
          ? null
          : {
              id: "44444444-4444-4444-8444-444444444444",
              title: "تنبيه من الإدارة",
              body: "تحديث مهم للأعضاء",
              image: null,
            },
      },
    }),
  );
  await page.route("**/api/notifications/messages/44444444-*", (r) => {
    read = true;
    return r.fulfill({
      json: {
        id: "44444444-4444-4444-8444-444444444444",
        title: "تنبيه من الإدارة",
        body: "تحديث مهم للأعضاء",
        link: null,
        image: null,
        createdAt: "2026-12-18T10:00:00Z",
      },
    });
  });
  await page.goto("/about");
  const popup = page.getByRole("dialog", { name: "تنبيه من الإدارة" });
  await expect(popup).toBeVisible();
  await expect(popup).toContainText("تحديث مهم للأعضاء");
  // النص كله داخل النافذة بحاشية، لا يُقص طرفه (بلاغ المالك 2026-12-22).
  const box = (await popup.boundingBox())!;
  for (const text of ["رسالة من إدارة أكلات جدتنا", "تحديث مهم للأعضاء"]) {
    const t = (await popup.getByText(text).boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(box.x + 12);
    expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width - 12);
  }
  await popup.getByRole("button", { name: "لاحقًا" }).click();
  await expect(popup).toBeHidden();
  // «لاحقًا» لهذه الزيارة: لا تعود مع التنقل.
  await page.goto("/guide");
  await expect(
    page.getByRole("dialog", { name: "تنبيه من الإدارة" }),
  ).toHaveCount(0);
  // زيارة جديدة: تعود، و«اقرأ الرسالة» يفتحها فلا تعود بعدها.
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/about");
  const again = page.getByRole("dialog", { name: "تنبيه من الإدارة" });
  await expect(again).toBeVisible();
  await again.getByRole("link", { name: "اقرأ الرسالة" }).click();
  await expect(page).toHaveURL(/\/notifications\/m\/44444444-/);
  await expect(
    page.getByRole("heading", { name: "تنبيه من الإدارة", level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "تنبيه من الإدارة" }),
  ).toHaveCount(0);
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "تنبيه من الإدارة" }),
  ).toHaveCount(0);
});

test("a failed send says why and keeps the message; a brief server outage is retried", async ({
  page,
}) => {
  await as(page, "admin");
  await page.route("**/api/admin/producers/pending", (r) =>
    r.fulfill({ json: { count: 0 } }),
  );
  await page.route("**/api/admin/messages/recipients**", (r) =>
    r.fulfill({ json: { items: [], total: 5 } }),
  );
  // أول قراءة للقائمة تصادف انقطاعًا لحظيًا (إعادة تشغيل عند النشر)، فتُعاد تلقائيًا بلا رسالة خطأ.
  let reads = 0;
  let posts = 0;
  await page.route("**/api/admin/messages", (r) => {
    if (r.request().method() === "POST") {
      posts++;
      return r.fulfill({ status: 502, body: "Bad Gateway" });
    }
    reads++;
    return reads === 1
      ? r.fulfill({ status: 503, body: "" })
      : r.fulfill({ json: [] });
  });
  await autoConfirm(page);
  await page.goto("/admin/messages");
  await expect(page.getByText("لم تُرسل رسالة بعد.")).toBeVisible();
  expect(reads).toBe(2);
  await expect(page.getByText(/تعذر إتمام الطلب/)).toHaveCount(0);
  await page.getByLabel("عنوان الرسالة").fill("تنبيه");
  await page.getByLabel("نص الرسالة").fill("نص مهم لا يضيع");
  await page.getByRole("button", { name: /^إرسال إلى/ }).click();
  await expect(page.getByRole("alert").first()).toContainText(
    "تعذر الإرسال: الخادم لا يرد الآن",
  );
  await expect(page.getByRole("alert").first()).toContainText(
    "رسالتك محفوظة في النموذج كما هي.",
  );
  await expect(page.getByRole("alert").first()).not.toContainText(
    /حاول مرة ثانية.*حاول مرة ثانية/,
  );
  // تظهر بجوار زر الإرسال، فتُرى على الجوال دون تمرير.
  await expect(page.getByRole("alert").first()).toBeInViewport();
  // الحفظ لا يُعاد تلقائيًا حتى لا تتكرر الرسالة، والنص باقٍ لإعادة المحاولة.
  expect(posts).toBe(1);
  await expect(page.getByLabel("عنوان الرسالة")).toHaveValue("تنبيه");
  await expect(page.getByLabel("نص الرسالة")).toHaveValue("نص مهم لا يضيع");
});
