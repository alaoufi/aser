import { test, expect } from "@playwright/test";

// ترحيب الأسرة يُختبر في family-welcome.spec؛ هنا نعدّه ظاهرًا في هذه الزيارة.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("jdatna:family-welcome", "1");
    } catch {}
  });
});

const user = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "أسرة الاختبار",
  phone: "+966500000011",
  role: "producer",
};
const nodes = [
  {
    id: "r",
    kind: "region",
    name: "القصيم",
    parentId: null,
    regionId: "qassim",
    cityId: null,
    legacy: false,
    label: "القصيم",
  },
  {
    id: "g",
    kind: "governorate",
    name: "محافظة الاختبار",
    parentId: "r",
    regionId: "qassim",
    cityId: null,
    legacy: false,
    label: "القصيم / محافظة الاختبار",
  },
  {
    id: "c",
    kind: "city",
    name: "مدينة الاختبار",
    parentId: "g",
    regionId: "qassim",
    cityId: "testcity",
    legacy: false,
    label: "القصيم / محافظة الاختبار / مدينة الاختبار",
  },
  {
    id: "a",
    kind: "center",
    name: "مركز أول",
    parentId: "c",
    regionId: "qassim",
    cityId: null,
    legacy: false,
    label: "القصيم / محافظة الاختبار / مدينة الاختبار / مركز أول",
  },
  {
    id: "b",
    kind: "center",
    name: "مركز ثان",
    parentId: "c",
    regionId: "qassim",
    cityId: null,
    legacy: false,
    label: "القصيم / محافظة الاختبار / مدينة الاختبار / مركز ثان",
  },
  {
    id: "h",
    kind: "neighborhood",
    name: "حي الاختبار",
    parentId: "a",
    regionId: "qassim",
    cityId: null,
    legacy: false,
    label: "القصيم / محافظة الاختبار / مدينة الاختبار / مركز أول / حي الاختبار",
  },
];
test("family chooses multiple hierarchical areas with fees and dependent resets", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user, registrationOpen: true } }),
  );
  await page.route("**/api/coverage", (r) => r.fulfill({ json: { nodes } }));
  let saved: any;
  await page.route("**/api/producer/coverage", async (r) => {
    if (r.request().method() === "PUT") {
      saved = r.request().postDataJSON();
      await r.fulfill({ json: { ok: true } });
    } else
      await r.fulfill({
        json: {
          areas: [],
          legacyAreas: [{ label: "بريدة (تغطية سابقة)", fee: null }],
        },
      });
  });
  await page.goto("/dashboard/coverage");
  await page.getByLabel("المنطقة", { exact: true }).selectOption("r");
  await page.getByLabel("المحافظة", { exact: true }).selectOption("g");
  await page.getByLabel("المدينة", { exact: true }).selectOption("c");
  // اختيار متعدد: يحدد ما يناسبه من المراكز والأحياء ثم «أضف المختارة».
  const centers = page.getByRole("group", { name: "المراكز — خارج المدينة" });
  await expect(centers.getByRole("checkbox")).toHaveCount(3);
  // الأحياء القديمة المسجلة تحت مركز تبقى قابلة للاختيار.
  await centers.getByRole("checkbox", { name: "حي الاختبار" }).check();
  await centers.getByRole("checkbox", { name: "مركز ثان" }).check();
  // اختصاران ظاهران: جميع أحياء المدينة، وجميع المراكز التابعة لها.
  await expect(
    page.getByRole("button", { name: "أضف جميع أحياء المدينة" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /أضف جميع المراكز التابعة للمدينة/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "أضف المختارة (2)" }).click();
  await expect(
    page.getByRole("button", { name: "أضف المختارة (0)" }),
  ).toBeDisabled();
  // «تحديد الكل» يحدد المراكز كلها دفعة.
  await centers.getByRole("button", { name: "تحديد الكل" }).click();
  await expect(
    centers.getByRole("button", { name: "إلغاء تحديد الكل" }),
  ).toBeVisible();
  await centers.getByRole("button", { name: "إلغاء تحديد الكل" }).click();
  await page
    .getByLabel("رسوم التوصيل (ريال، اختيارية)", { exact: true })
    .first()
    .fill("10");
  await page.getByRole("button", { name: "حفظ التغطية", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("تم حفظ نطاقات التغطية");
  expect(saved).toEqual({
    customAreas: [],
    areas: [
      { nodeId: "h", fee: 10 },
      { nodeId: "b", fee: null },
    ],
  });
  await expect(page.getByText(/تغطية التوصيل السابقة محفوظة/)).toBeVisible();
  await page.getByLabel("المنطقة", { exact: true }).selectOption("");
  await expect(page.getByLabel("المحافظة", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("المدينة", { exact: true })).toHaveValue("");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
test("admin approves a new family with a deadline for its documents, sees what was done, and leaves the card", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: { user: { ...user, role: "admin" }, registrationOpen: true },
    }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({
      json: {
        producers: [
          {
            id: "00000000-0000-4000-8000-000000000002",
            name: "أسرة دون مرفقات",
            cityName: "القصيم",
            status: "pending",
            documentType: "producer_certificate",
            documentId: null,
            reviewReason: null,
          },
        ],
      },
    }),
  );
  await page.route("**/api/admin/couriers", (r) =>
    r.fulfill({ json: { couriers: [] } }),
  );
  let body: any;
  await page.route("**/api/admin/producers/*/review", async (r) => {
    body = r.request().postDataJSON();
    await r.fulfill({
      json: { status: "approved", docsDueAt: "2027-01-15T09:00:00.000Z" },
    });
  });
  // كل ما يخص الأسر في «الأسر المنتجة» (قرار المالك 2026-11-28)، وبطاقتها تفتح من الرابط.
  await page.goto(
    "/admin/producers?family=00000000-0000-4000-8000-000000000002",
  );
  await expect(page.getByText("لم ترفق مستندات بعد")).toBeVisible();
  // الأسرة الجديدة: ثلاثة خيارات فقط (طلب المالك 2026-12-31).
  await page
    .getByRole("radio", { name: /غير مكتملة المستندات، وتُعطى مهلة/ })
    .check();
  await page
    .getByLabel(/ملاحظة للأسرة المنتجة/)
    .fill("تم التفعيل. نرجو إرفاق شهادة الأسرة المنتجة");
  const confirm = page.getByLabel(
    "راجعت بيانات الأسرة المنتجة وأوافق على تفعيل حسابها.",
  );
  await expect(confirm).toHaveAttribute("required", "");
  await confirm.check();
  await page.getByRole("button", { name: "حفظ قرار المراجعة" }).click();
  // الرسالة توضح القرار والمهلة بتاريخها وأن الأسرة أُبلغت، ثم تُغلق البطاقة ويُزال رابطها.
  const toast = page.locator(".save-toast");
  await expect(toast).toContainText(
    "تمت الموافقة على أسرة «أسرة دون مرفقات» مع مهلة لإكمال المستندات حتى",
  );
  await expect(toast).toContainText("2027");
  await expect(toast).toContainText("وصلها إشعار");
  await expect(
    page.locator("#family-00000000-0000-4000-8000-000000000002 form"),
  ).toHaveCount(0);
  await expect(page).not.toHaveURL(/family=/);
  expect(body).toEqual({
    decision: "grace",
    reason: "تم التفعيل. نرجو إرفاق شهادة الأسرة المنتجة",
    eligibilityConfirmed: true,
  });
});

test("an approved family is edited with the same three choices only", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: { user: { ...user, role: "admin" }, registrationOpen: true },
    }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({
      json: {
        producers: [
          {
            id: "00000000-0000-4000-8000-000000000004",
            name: "أسرة معتمدة",
            cityName: "القصيم",
            status: "approved",
            verified: true,
            documentType: "producer_certificate",
            documentId: null,
            reviewReason: null,
          },
        ],
      },
    }),
  );
  await page.route("**/api/admin/couriers", (r) =>
    r.fulfill({ json: { couriers: [] } }),
  );
  await page.goto(
    "/admin/producers?family=00000000-0000-4000-8000-000000000004",
  );
  const card = page.locator("#family-00000000-0000-4000-8000-000000000004");
  const choices = card.getByRole("group", { name: "قرار الموافقة" });
  await expect(choices.getByRole("radio")).toHaveCount(3);
  // لا قائمة الخيارات الخمسة القديمة.
  await expect(
    card.getByRole("combobox", { name: "القرار", exact: true }),
  ).toHaveCount(0);
  await expect(card).not.toContainText("يُستثنى من الشروط");
});

test("holding a new family requires the missing documents, and the message says it is not approved", async ({
  page,
}) => {
  await page.route("**/api/session", (r) =>
    r.fulfill({
      json: { user: { ...user, role: "admin" }, registrationOpen: true },
    }),
  );
  await page.route("**/api/admin/producers", (r) =>
    r.fulfill({
      json: {
        producers: [
          {
            id: "00000000-0000-4000-8000-000000000003",
            name: "أسرة ناقصة",
            cityName: "القصيم",
            status: "pending",
            documentType: "producer_certificate",
            documentId: null,
            reviewReason: null,
          },
        ],
      },
    }),
  );
  await page.route("**/api/admin/couriers", (r) =>
    r.fulfill({ json: { couriers: [] } }),
  );
  let body: any;
  await page.route("**/api/admin/producers/*/review", async (r) => {
    body = r.request().postDataJSON();
    await r.fulfill({ json: { status: "rejected", docsDueAt: null } });
  });
  await page.goto(
    "/admin/producers?family=00000000-0000-4000-8000-000000000003",
  );
  await page.getByRole("radio", { name: /وتُحجب حتى تُكملها/ }).check();
  const reason = page.getByLabel(/المستندات المطلوبة من الأسرة/);
  await expect(reason).toHaveAttribute("required", "");
  // الحجب لا يحتاج تأكيد التفعيل.
  await expect(
    page.getByLabel("راجعت بيانات الأسرة المنتجة وأوافق على تفعيل حسابها."),
  ).not.toHaveAttribute("required", "");
  await reason.fill("شهادة الأسرة المنتجة");
  await page.getByRole("button", { name: "حفظ قرار المراجعة" }).click();
  await expect(page.locator(".save-toast")).toContainText(
    "لم تتم الموافقة على أسرة «أسرة ناقصة»: محجوبة عن العملاء حتى تُكمل مستنداتها",
  );
  expect(body).toEqual({
    decision: "rejected",
    reason: "شهادة الأسرة المنتجة",
    eligibilityConfirmed: false,
  });
});

test("family adds several named neighborhoods and centers under legacy cities, persists and removes own picks", async ({
  page,
}) => {
  const city1 = { ...nodes[2], parentId: "r", legacy: true };
  const city2 = {
    ...city1,
    id: "c2",
    name: "مدينة ثانية",
    label: "القصيم / مدينة ثانية",
  };
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user, registrationOpen: true } }),
  );
  await page.route("**/api/coverage", (r) =>
    r.fulfill({ json: { nodes: [nodes[0], city1, city2] } }),
  );
  let saved: any = { areas: [{ nodeId: "c2", fee: 7 }], customAreas: [] };
  await page.route("**/api/producer/coverage", (r) => {
    if (r.request().method() === "PUT") {
      saved = r.request().postDataJSON();
      return r.fulfill({ json: { ok: true } });
    }
    return r.fulfill({
      json: { ...saved, legacyAreas: [{ label: "تغطية قديمة", fee: 3 }] },
    });
  });
  await page.goto("/dashboard/coverage");
  await page.getByLabel("المنطقة", { exact: true }).selectOption("r");
  await page.getByLabel("المدينة", { exact: true }).selectOption("c");
  // الحي داخل المدينة والمركز خارجها: كل واحد يضاف بنوعه.
  await page.getByLabel("اسم الحي", { exact: true }).fill("حي أول");
  await page.getByRole("button", { name: "أضف الحي", exact: true }).click();
  await page.getByLabel("نوع النطاق").selectOption("center");
  await page.getByLabel("اسم المركز", { exact: true }).fill("مركز أول");
  await page.getByRole("button", { name: "أضف المركز", exact: true }).click();
  await page.getByLabel("نوع النطاق").selectOption("neighborhood");
  await page.getByLabel("اسم الحي", { exact: true }).fill("حي ثان");
  await page.getByRole("button", { name: "أضف الحي", exact: true }).click();
  await page
    .getByLabel("رسوم التوصيل (ريال، اختيارية)", { exact: true })
    .first()
    .fill("10");
  await page.getByLabel("اسم الحي", { exact: true }).fill("يجب مسحه");
  await page.getByLabel("المدينة", { exact: true }).selectOption("c2");
  await expect(page.getByLabel("اسم الحي", { exact: true })).toHaveValue("");
  await page.getByLabel("نوع النطاق").selectOption("center");
  await page.getByLabel("اسم المركز", { exact: true }).fill("مركز آخر");
  await page.getByRole("button", { name: "أضف المركز", exact: true }).click();
  await page.getByRole("button", { name: "حفظ التغطية", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("تم حفظ نطاقات التغطية");
  expect(saved).toEqual({
    areas: [{ nodeId: "c2", fee: 7 }],
    customAreas: [
      { cityNodeId: "c", center: null, neighborhood: "حي أول", fee: 10 },
      { cityNodeId: "c", center: "مركز أول", neighborhood: null, fee: null },
      { cityNodeId: "c", center: null, neighborhood: "حي ثان", fee: null },
      { cityNodeId: "c2", center: "مركز آخر", neighborhood: null, fee: null },
    ],
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "إزالة حي أول", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "إزالة حي ثان", exact: true }).click();
  await page.getByRole("button", { name: "حفظ التغطية", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("تم حفظ نطاقات التغطية");
  expect(saved.customAreas).toHaveLength(3);
  expect(saved.areas).toEqual([{ nodeId: "c2", fee: 7 }]);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.screenshot({
    path: "artifacts/coverage-custom-form.png",
    fullPage: true,
  });
});
