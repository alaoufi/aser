import { test, expect } from "@playwright/test";

const categories = [
  {
    id: "1",
    name: "الحلويات",
    slug: "sweets",
    icon: "✦",
    parentId: null,
    productCount: 3,
    childCount: 0,
    familyCount: 1,
    stats: { families: 1, products: 3, live: 2 },
  },
  {
    id: "2",
    name: "المشروبات",
    slug: "drinks",
    icon: "✦",
    parentId: null,
    productCount: 0,
    childCount: 1,
    familyCount: 0,
    stats: { families: 2, products: 4, live: 4 },
  },
  {
    id: "3",
    name: "مشروبات باردة",
    slug: "cold",
    icon: "✦",
    parentId: "2",
    productCount: 0,
    childCount: 0,
    familyCount: 2,
    stats: { families: 2, products: 4, live: 4 },
  },
];

test("tapping a category opens it right below for editing, and it is deleted only when empty", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "a", name: "مدير", phone: "+966500000009", role: "admin" },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/summary", (r) =>
    r.fulfill({ json: { summary: {} } }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({ json: { producers: [] } }),
  );
  const sent: { method: string; body: unknown }[] = [];
  await page.route("**/api/admin/categories", async (r) => {
    const method = r.request().method();
    if (method === "GET") return r.fulfill({ json: { categories } });
    sent.push({ method, body: r.request().postDataJSON() });
    return r.fulfill({ json: { ok: true } });
  });
  // كل قسم بمساره في القائمة الجانبية (src/lib/admin-nav.ts).
  await page.goto("/admin/categories");
  const row = (name: string) =>
    page.getByRole("button", { name: new RegExp(name) }).first();
  await expect(page.getByRole("button", { name: "حذف القسم" })).toHaveCount(0);

  // قسم له منتجات: يفتح تحته مباشرة، ويُعدَّل، وحذفه متاح مع تنبيه بعدد منتجاته.
  await row("الحلويات").click();
  await expect(row("الحلويات")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("اسم القسم")).toHaveValue("الحلويات");
  await expect(page.getByRole("button", { name: "حذف القسم" })).toBeEnabled();
  await expect(page.getByText(/على هذا القسم 3 منتج/)).toBeVisible();
  await page.getByLabel("اسم القسم").fill("الحلويات الشعبية");
  await page.getByRole("button", { name: "حفظ التعديلات" }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({
    method: "PATCH",
    body: { id: "1", name: "الحلويات الشعبية" },
  });

  // فتح قسم آخر يغلق السابق؛ قسم تحته فرعي لا يُحذف.
  await row("^✦ المشروبات ").click();
  await expect(page.getByLabel("اسم القسم")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "حذف القسم" })).toBeDisabled();

  // قسم فارغ: حذف بتأكيد.
  await row("مشروبات باردة").click();
  await page.getByRole("button", { name: "حذف القسم" }).click();
  await expect(
    page.getByText("سيُزال القسم من اختيارات 2 أسرة منتجة."),
  ).toBeVisible();
  await page.getByRole("button", { name: "تأكيد حذف «مشروبات باردة»" }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toEqual({ method: "DELETE", body: { id: "3" } });
  await expect(page.getByLabel("اسم القسم")).toHaveCount(0);
});

// «إحصائية الأقسام» (طلب المالك 2026-11-28): لكل قسم رئيسي أسره ومنتجاته والمعروض، الأكثر أسرًا أولًا.
test("admin sees how many families and products each section has", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "a", name: "مدير", phone: "+966500000009", role: "admin" },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/summary", (r) =>
    r.fulfill({ json: { summary: {} } }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({ json: { producers: [] } }),
  );
  await page.route("**/api/admin/categories", (r) =>
    r.fulfill({ json: { categories } }),
  );
  await page.goto("/admin/categories");
  const stats = page.getByRole("region", { name: "إحصائية الأقسام" });
  const rows = stats.getByRole("row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveText(/المشروبات\s*2\s*4\s*4/);
  await expect(rows.nth(2)).toHaveText(/الحلويات\s*1\s*3\s*2/);
  // الفرعي لا يظهر في الجدول؛ وسطر كل قسم بعدد أسره ومنتجاته.
  await expect(stats).not.toContainText("مشروبات باردة");
  await expect(
    page.getByRole("button", { name: /الحلويات/ }).first(),
  ).toContainText("1 أسرة منتجة · 3 منتج");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

// نقل المنتجات من قسم لآخر (طلب المالك 2026-12-20): كلها ليتحرر القسم للحذف، أو منتجًا إلى قسمه الصحيح.
test("products move to another section, all at once or one by one, after a confirmation", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "a", name: "مدير", phone: "+966500000009", role: "admin" },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/summary", (r) =>
    r.fulfill({ json: { summary: {} } }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({ json: { producers: [] } }),
  );
  await page.route("**/api/admin/categories", (r) =>
    r.fulfill({ json: { categories } }),
  );
  let items = [
    { id: "p1", name: "كنافة", producerName: "مطبخ ام فهد", visible: true },
    { id: "p2", name: "قهوة", producerName: "بيت نورة", visible: false },
  ];
  const posted: unknown[] = [];
  let families = [
    { id: "f1", name: "مطبخ ام فهد", products: 1 },
    { id: "f2", name: "بيت نورة", products: 0 },
  ];
  const postedFamilies: unknown[] = [];
  await page.route("**/api/admin/categories/families**", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({ json: { families } });
    const body = r.request().postDataJSON() as { producerIds?: string[] };
    postedFamilies.push(body);
    const moved = body.producerIds ?? families.map((f) => f.id);
    families = families.filter((f) => !moved.includes(f.id));
    return r.fulfill({
      json: {
        moved: moved.length,
        products: moved.includes("f1") ? 1 : 0,
        fromName: "الحلويات",
        toName: "مشروبات باردة",
      },
    });
  });
  await page.route("**/api/admin/categories/products**", (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({ json: { products: items } });
    const body = r.request().postDataJSON() as { productIds?: string[] };
    posted.push(body);
    const moved = body.productIds ?? items.map((i) => i.id);
    items = items.filter((i) => !moved.includes(i.id));
    return r.fulfill({
      json: {
        moved: moved.length,
        familiesAdded: 1,
        fromName: "الحلويات",
        toName: "مشروبات باردة",
      },
    });
  });
  await page.goto("/admin/categories");
  await page
    .getByRole("button", { name: /الحلويات/ })
    .first()
    .click();
  const box = page.getByRole("group", {
    name: "نقل المنتجات والأسر إلى قسم آخر",
  });
  await expect(box.getByText("كنافة — مطبخ ام فهد")).toBeVisible();
  await expect(box.getByText("قهوة — بيت نورة (مخفي)")).toBeVisible();
  // بلا قسم مختار لا يُنقل شيء.
  await expect(
    box.getByRole("button", { name: "نقل كل المنتجات (2)" }),
  ).toBeDisabled();
  await box.getByLabel("انقل إلى القسم").selectOption("3");
  await box.screenshot({ path: "test-results/category-move.png" });
  // منتج واحد إلى قسمه الصحيح، بتأكيد.
  await box.getByRole("button", { name: "نقل قهوة" }).click();
  const confirm = page.locator(".confirm-dialog[open]");
  await expect(confirm).toContainText(
    "نقل «قهوة» إلى «المشروبات — مشروبات باردة»؟",
  );
  await confirm.getByRole("button", { name: "نعم، انقل" }).click();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0]).toEqual({ from: "1", to: "3", productIds: ["p2"] });
  await expect(page.locator(".save-toast")).toContainText(
    "نُقل 1 منتج من «الحلويات» إلى «مشروبات باردة»، وأُضيف «مشروبات باردة» لأقسام 1 أسرة.",
  );
  await expect(box.getByText("قهوة — بيت نورة (مخفي)")).toHaveCount(0);
  // الكل: «تراجع» لا ينقل، ثم «نعم».
  await box.getByRole("button", { name: "نقل كل المنتجات (1)" }).click();
  await confirm.getByRole("button", { name: "تراجع" }).click();
  expect(posted.length).toBe(1);
  await box.getByRole("button", { name: "نقل كل المنتجات (1)" }).click();
  await confirm.getByRole("button", { name: "نعم، انقل" }).click();
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1]).toEqual({ from: "1", to: "3" });
  await expect(box.getByText("لا منتجات على هذا القسم الآن.")).toBeVisible();
  // الأسر التي اختارت القسم تُنقل كذلك (2026-12-21): واحدة ثم الكل.
  await expect(box.getByText("مطبخ ام فهد (1 منتج في القسم)")).toBeVisible();
  await box.getByRole("button", { name: "نقل أسرة بيت نورة" }).click();
  await expect(confirm).toContainText("نقل أسرة «بيت نورة» إلى");
  await confirm.getByRole("button", { name: "نعم، انقل" }).click();
  await expect.poll(() => postedFamilies.length).toBe(1);
  expect(postedFamilies[0]).toEqual({
    from: "1",
    to: "3",
    producerIds: ["f2"],
  });
  await expect(page.locator(".save-toast")).toContainText(
    "نُقلت 1 أسرة من «الحلويات» إلى «مشروبات باردة».",
  );
  await box.getByRole("button", { name: "نقل كل الأسر (1)" }).click();
  await confirm.getByRole("button", { name: "نعم، انقل" }).click();
  await expect.poll(() => postedFamilies.length).toBe(2);
  expect(postedFamilies[1]).toEqual({ from: "1", to: "3" });
  await expect(page.locator(".save-toast")).toContainText("ومعها 1 منتج");
  await expect(
    box.getByText("لا منتجات ولا أسر على هذا القسم الآن، ويمكن حذفه."),
  ).toBeVisible();
});

// ترتيب الأقسام بالأسهم (طلب المالك 2026-12-21): بين أقسام المستوى نفسه، والطرفان معطّلان.
test("sections are reordered with the up and down arrows", async ({ page }) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: {
        user: { id: "a", name: "مدير", phone: "+966500000009", role: "admin" },
        registrationOpen: true,
      },
    }),
  );
  await page.route("**/api/admin/summary", (r) =>
    r.fulfill({ json: { summary: {} } }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({ json: { producers: [] } }),
  );
  let list = categories;
  await page.route("**/api/admin/categories", (r) =>
    r.fulfill({ json: { categories: list } }),
  );
  let sent: unknown;
  await page.route("**/api/admin/categories/order", (r) => {
    sent = r.request().postDataJSON();
    list = [categories[1], categories[2], categories[0]];
    return r.fulfill({
      json: { ok: true, moved: true, name: "المشروبات", position: 1 },
    });
  });
  await page.goto("/admin/categories");
  const up = (n: string) =>
    page.getByRole("button", { name: `تحريك قسم ${n} لأعلى`, exact: true });
  const down = (n: string) =>
    page.getByRole("button", { name: `تحريك قسم ${n} لأسفل`, exact: true });
  await expect(up("الحلويات")).toBeDisabled();
  await expect(down("المشروبات")).toBeDisabled();
  // الفرعي الوحيد في مستواه: لا يتحرك.
  await expect(up("مشروبات باردة")).toBeDisabled();
  await expect(down("مشروبات باردة")).toBeDisabled();
  await up("المشروبات").click();
  expect(sent).toEqual({ id: "2", direction: "up" });
  await expect(
    page.getByText("نُقل قسم «المشروبات» لأعلى؛ ترتيبه الآن 1 في الموقع كله."),
  ).toBeVisible();
  await expect(up("المشروبات")).toBeDisabled();
  await expect(down("الحلويات")).toBeDisabled();
  await expect(up("الحلويات")).toBeEnabled();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
