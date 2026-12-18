import { test, expect, type Page } from "@playwright/test";

/**
 * «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18): لوحة الأسرة (المنضمون والمدعوون ومن تعامل معها بزر دعوة،
 * ونموذج الرسالة بحد اليوم)، واسم القائمة نص واحد من «نصوص الموقع».
 */
async function family(page: Page) {
  await page.addInitScript(() =>
    sessionStorage.setItem("jdatna:family-welcome", "1"),
  );
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: {
          id: "f",
          name: "أم سالم",
          phone: "+966500000041",
          role: "producer",
          familyName: "أكلات نجدية",
        },
        registrationOpen: true,
      },
    }),
  );
}

test("a family sees its list, invites a past customer, and sends one message to its members", async ({
  page,
}) => {
  await family(page);
  const calls: { method: string; body: unknown }[] = [];
  let remaining = 1;
  let invited = [{ id: "i1", name: "نورة", at: "2026-12-18T09:00:00Z" }];
  let contacts = [{ id: "c1", name: "" }];
  const data = () => ({
    family: "أكلات نجدية",
    members: [{ id: "m1", name: "سارة", at: "2026-12-17T09:00:00Z" }],
    invited,
    contacts,
    sent: remaining
      ? []
      : [
          {
            id: "s1",
            title: "كليجا طازجة",
            body: "وصلت دفعة جديدة",
            recipients: 1,
            createdAt: "2026-12-18T10:00:00Z",
            product: "كليجا",
          },
        ],
    products: [{ id: "11111111-1111-4111-8111-111111111111", name: "كليجا" }],
    remaining,
    perDay: 1,
  });
  await page.route("**/api/producer/interest", async (r) => {
    const method = r.request().method();
    if (method !== "GET")
      calls.push({ method, body: r.request().postDataJSON() });
    if (method === "POST") {
      invited = [
        ...invited,
        { id: "c1", name: "", at: "2026-12-18T11:00:00Z" },
      ];
      contacts = [];
    }
    if (method === "PUT") remaining = 0;
    await r.fulfill({
      json: method === "PUT" ? { ...data(), delivered: 1 } : data(),
    });
  });
  await page.goto("/dashboard/interest");
  await expect(
    page.getByRole("heading", { level: 1, name: "قائمة المهتمين مع أسرتك" }),
  ).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "أقسام الأسرة المنتجة" });
  await expect(
    tabs.getByRole("link", { name: "قائمة المهتمين" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("region", { name: "المنضمون (1)" }),
  ).toContainText("سارة");
  await expect(
    page.getByRole("region", { name: "دعوات تنتظر الرد (1)" }),
  ).toContainText("نورة");
  // من تعامل مع الأسرة بلا اسم: «عضو بلا اسم»، وزر الدعوة.
  const contactsBox = page.getByRole("region", {
    name: "عملاء تعاملوا معك ولم ينضموا (1)",
  });
  await expect(contactsBox).toContainText("عضو بلا اسم");
  await contactsBox.getByRole("button", { name: "دعوة عضو بلا اسم" }).click();
  await expect(
    page.getByRole("region", { name: "دعوات تنتظر الرد (2)" }),
  ).toBeVisible();

  const form = page.getByRole("form", { name: "رسالة لقائمة المهتمين" });
  await expect(form).toContainText("المتبقي اليوم: 1 من 1");
  await form.getByLabel("عنوان الرسالة").fill("كليجا طازجة");
  await form.getByLabel("نص الرسالة").fill("وصلت دفعة جديدة");
  await form.getByLabel("منتج (اختياري)").selectOption({ label: "كليجا" });
  await form.getByRole("button", { name: "إرسال إلى 1" }).click();
  await expect(page.getByRole("status")).toContainText("أُرسلت الرسالة إلى 1.");
  await expect(form).toContainText("المتبقي اليوم: 0 من 1");
  await expect(
    form.getByRole("button", { name: "إرسال إلى 1" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("region", { name: "الرسائل المرسلة" }),
  ).toContainText("كليجا طازجة");
  expect(calls).toEqual([
    { method: "POST", body: { user: "c1" } },
    {
      method: "PUT",
      body: {
        title: "كليجا طازجة",
        body: "وصلت دفعة جديدة",
        product: "11111111-1111-4111-8111-111111111111",
      },
    },
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
