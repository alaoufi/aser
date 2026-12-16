import { test, expect, type Page } from "@playwright/test";
import { pickDate } from "./date-parts";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

test.describe("requests on a real isolated catalog product", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const userId = randomUUID(),
    producerId = randomUUID(),
    productId = randomUUID();
  const offerId = randomUUID(),
    receiptId = randomUUID();
  const productName = "طبق اختبار طلبات المتصفح";
  let pool: Pool | undefined,
    fixtureStarted = false;
  const dateAfter = (days: number) =>
    new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  test.beforeAll(async () => {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 2,
      statement_timeout: 10000,
    });
    const name = (await pool.query("SELECT current_database() AS name")).rows[0]
      .name as string;
    expect(
      name.startsWith("jdatna_test_"),
      "Browser fixtures require isolated jdatna_test_ database",
    ).toBe(true);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0];
    expect(
      city,
      "Scratch migrations must include an existing city",
    ).toBeTruthy();
    fixtureStarted = true;
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'اختبار متصفح',$2,'producer',now())",
      [userId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة اختبار الطلبات',$4,$5,'approved')",
      [producerId, userId, "orders-browser-" + producerId, city.id, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,$3,'منتج معزول لاختبار واجهة الطلب',25,'وجبة','available')",
      [productId, producerId, productName],
    );
  });
  test.afterAll(async () => {
    try {
      if (pool && fixtureStarted) {
        await pool.query("DELETE FROM jdatna.products WHERE id=$1", [
          productId,
        ]);
        await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
          producerId,
        ]);
        await pool.query("DELETE FROM jdatna.users WHERE id=$1", [userId]);
      }
    } finally {
      await pool?.end();
    }
  });
  async function session(page: Page, member = false) {
    await page.route("**/api/session", (route) =>
      route.fulfill({
        json: {
          user: member
            ? {
                id: userId,
                name: "عميل اختبار",
                phone: "+966500000001",
                role: "customer",
              }
            : null,
          registrationOpen: false,
        },
      }),
    );
  }
  async function fillGuest(page: Page) {
    const form = page.getByRole("region", { name: "طلب المنتج" });
    // لا خانة اسم ولا تاريخ في «طلب» (طلب المالك 2026-12-16): الاسم من الحساب، والتاريخ آلي.
    await expect(form.getByLabel("الاسم", { exact: true })).toHaveCount(0);
    await expect(form.getByLabel("الجوال", { exact: true })).toHaveValue(
      "+966500000001",
    );
    return form;
  }
  test("a visitor writes the order first, then registers in place and sends it without losing it", async ({
    page,
  }, info) => {
    // قرار المالك 2026-12-08: لا يُرفض طلب الزائر؛ يسجّل تسجيلًا ميسّرًا (الاسم والجوال وكلمة المرور ثم الرمز) ويكمل.
    let signedIn = false;
    const member = {
      id: userId,
      name: "زائر سجّل",
      phone: "+966500000009",
      role: "customer",
    };
    await page.route("**/api/session", (route) =>
      route.fulfill({
        json: { user: signedIn ? member : null, registrationOpen: true },
      }),
    );
    const calls: Record<string, unknown> = {};
    await page.route("**/api/auth/request-otp", (r) => {
      calls.request = r.request().postDataJSON();
      return r.fulfill({ json: { challengeId: "guest-challenge" } });
    });
    await page.route("**/api/auth/verify-otp", (r) => {
      calls.verify = r.request().postDataJSON();
      return r.fulfill({
        json: { user: member, next: "/orders", canSetCredentials: true },
      });
    });
    await page.route("**/api/auth/credentials", (r) => {
      calls.credentials = r.request().postDataJSON();
      signedIn = true;
      return r.fulfill({ json: { user: member, next: "/orders" } });
    });
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/orders", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: receiptId, status: "pending" },
      });
    });
    await page.goto(`/products/${productId}`);
    const form = page.getByRole("region", { name: "طلب المنتج" });
    // الزائر يرى نموذج الطلب كاملًا (بلا خانة الجوال؛ يكتبه في التسجيل).
    await expect(form.getByLabel("الجوال", { exact: true })).toHaveCount(0);
    await form
      .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
      .click();
    // التسجيل الميسّر داخل الطلب: الاسم يُكتب فيه (لا خانة اسم في الطلب).
    const signup = form.getByTestId("order-signup");
    await expect(signup).toContainText("سجّل لإكمال طلبك");
    await signup.getByLabel("الاسم", { exact: true }).fill("زائر سجّل");
    await signup.getByLabel("رقم الجوال", { exact: true }).fill("0500000009");
    await signup.screenshot({ path: info.outputPath("order-signup.png") });
    await signup.getByLabel("كلمة المرور", { exact: true }).fill("ab#1");
    await signup.getByLabel("تأكيد كلمة المرور").fill("ab#1");
    await signup.getByRole("button", { name: "أرسل رمز التحقق" }).click();
    await signup.getByLabel("رمز التحقق", { exact: true }).fill("1234");
    await signup.getByRole("button", { name: "تحقق ومتابعة" }).click();
    expect(calls.verify).toMatchObject({
      name: "زائر سجّل",
      purpose: "signup",
    });
    // يعود للطلب مباشرة: المراجعة بالجوال الجديد، ثم الإرسال.
    const review = form.getByRole("region", { name: "مراجعة الطلب" });
    await expect(review).toBeVisible();
    await expect(review).toContainText("+966500000009");
    await review.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
    await expect(form.getByRole("status")).toContainText(
      "تم إرسال طلبك للأسرة المنتجة",
    );
    // الاسم من الحساب على الخادم، و«طلب» بلا وجبة ليوم واحد.
    expect(sent.at(-1)).toMatchObject({ days: 1 });
    expect(sent.at(-1)).not.toHaveProperty("meal");
    expect(sent.at(-1)).not.toHaveProperty("name");
  });
  test("«order» shows only the order fields for one day, «subscription» shows the period options", async ({
    page,
  }) => {
    // طلب المالك 2026-12-15: زرّان، والطلب ليوم واحد بحقوله فقط.
    await session(page, true);
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/orders", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: receiptId, status: "pending" },
      });
    });
    await page.goto(`/products/${productId}`);
    const form = await fillGuest(page);
    const kinds = form.getByRole("group", { name: "نوع الطلب" });
    await expect(kinds.getByRole("button", { name: "🧺 طلب" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      form.getByRole("combobox", { name: "طريقة تحديد المدة" }),
    ).toHaveCount(0);
    await expect(form.getByRole("group", { name: "المنتجات" })).toBeVisible();
    // لا تاريخ ولا وجبة في «طلب».
    await expect(
      form.getByRole("group", { name: "تاريخ البداية" }),
    ).toHaveCount(0);
    await expect(form.getByRole("combobox", { name: "الوجبة" })).toHaveCount(0);
    // العنوان والحقل في سطر واحد: ارتفاع الصف بارتفاع الحقل.
    // المنتج الذي دخل منه العميل أول المنتجات، بعدده (طلب المالك 2026-12-16).
    await expect(
      form.getByRole("spinbutton", { name: `عدد ${productName}` }),
    ).toHaveValue("1");
    await kinds.getByRole("button", { name: "📅 اشتراك" }).click();
    await expect(
      form.getByRole("combobox", { name: "طريقة تحديد المدة" }),
    ).toHaveValue("week");
    await expect(
      form.getByLabel("الكمية لكل يوم", { exact: true }),
    ).toBeVisible();
    await kinds.getByRole("button", { name: "🧺 طلب" }).click();
    await form
      .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
      .click();
    await form.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ days: 1 });
    expect(sent[0].startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sent[0]).not.toHaveProperty("meal");
  });
  test("«order» takes more products of the same family with their counts, or sends them to the chat", async ({
    page,
  }) => {
    // طلب المالك 2026-12-16: المنتج الذي دخل منه، وإضافة منتجات الأسرة نفسها بأعدادها،
    // وكل منتج طلب للأسرة؛ أو نقلها للمحادثة للاستفسار وإكمال الاتفاق.
    const second = randomUUID();
    await pool!.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'قرصان الاختبار','',30,'صحن','available')",
      [second, producerId],
    );
    try {
      await session(page, true);
      const sent: Record<string, unknown>[] = [];
      await page.route("**/api/orders", (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({
          status: 201,
          json: { id: randomUUID(), status: "pending" },
        });
      });
      await page.goto(`/products/${productId}`);
      const form = await fillGuest(page);
      const items = form.getByRole("group", { name: "المنتجات" });
      await items
        .getByRole("combobox")
        .selectOption({ label: "قرصان الاختبار" });
      await items
        .getByRole("button", { name: "زيادة عدد قرصان الاختبار" })
        .click();
      await items
        .getByRole("button", { name: "زيادة عدد قرصان الاختبار" })
        .click();
      await expect(
        items.getByRole("spinbutton", { name: "عدد قرصان الاختبار" }),
      ).toHaveValue("3");
      // السعر تحت كل منتج، والإجمالي: 25×1 + 30×3 = 115 (طلب المالك 2026-12-16).
      // سعر كل منتج يتحدث مع عدده (طلب المالك 2026-12-16).
      await expect(items).toContainText("90 ر.س (30 ر.س × 3)");
      await expect(items).toContainText("25 ر.س / وجبة");
      await expect(form.getByTestId("order-total")).toContainText(
        "الإجمالي 115 ر.س",
      );
      await form
        .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
        .click();
      const review = form.getByRole("region", { name: "مراجعة الطلب" });
      await expect(review).toContainText(`${productName} × 1`);
      await expect(review).toContainText("قرصان الاختبار × 3 — 90 ر.س");
      await expect(review).toContainText("الإجمالي115 ر.س");
      await review.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
      await expect.poll(() => sent.length).toBe(2);
      expect(sent[0]).toMatchObject({ productId, quantity: 1 });
      expect(sent[1]).toMatchObject({ productId: second, quantity: 3 });
      expect(sent[0].requestKey).not.toBe(sent[1].requestKey);

      // نقلها للمحادثة بدل الإرسال.
      const conversation = randomUUID();
      let message = "";
      await page.route("**/api/conversations", (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 201, json: { id: conversation } })
          : route.fallback(),
      );
      await page.route(`**/api/conversations/${conversation}`, (route) => {
        if (route.request().method() === "POST")
          message = route.request().postDataJSON().body;
        return route.fulfill({ status: 201, json: {} });
      });
      await page.goto(`/products/${productId}`);
      const again = page.getByRole("region", { name: "طلب المنتج" });
      await again
        .getByRole("group", { name: "المنتجات" })
        .getByRole("combobox")
        .selectOption({ label: "قرصان الاختبار" });
      await again
        .getByRole("button", { name: "💬 أرسل المنتجات للمحادثة للاستفسار" })
        .click();
      await expect.poll(() => message).toContain(`• ${productName} × 1`);
      expect(message).toContain("• قرصان الاختبار × 1");
    } finally {
      await pool!.query("DELETE FROM jdatna.products WHERE id=$1", [second]);
    }
  });
  test("«price by agreement» opens the chat with a question about that product's price", async ({
    page,
  }) => {
    // طلب المالك 2026-12-16: «السعر بالاتفاق» رابط للمحادثة بعبارة «أستفسر عن سعر منتج …».
    const agreed = randomUUID();
    await pool!.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'مرقوق بالاتفاق','',NULL,'صحن','available')",
      [agreed, producerId],
    );
    try {
      await session(page, true);
      const conversation = randomUUID();
      let message = "";
      await page.route("**/api/conversations", (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 201, json: { id: conversation } })
          : route.fallback(),
      );
      await page.route(`**/api/conversations/${conversation}`, (route) => {
        if (route.request().method() === "POST")
          message = route.request().postDataJSON().body;
        return route.fulfill({ status: 201, json: {} });
      });
      await page.goto(`/products/${agreed}`);
      await page
        .locator(".product-price")
        .getByRole("button", { name: "السعر بالاتفاق — استفسر عنه" })
        .click();
      await expect
        .poll(() => message)
        .toBe("السلام عليكم، أستفسر عن سعر منتج «مرقوق بالاتفاق».");
      await expect(page).toHaveURL(/\/messages\?c=/);
    } finally {
      await pool!.query("DELETE FROM jdatna.products WHERE id=$1", [agreed]);
    }
  });
  test("member week, month and inclusive end-date submit clear non-payment requests", async ({
    page,
  }) => {
    await session(page, true);
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/orders", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: receiptId, status: "pending" },
      });
    });
    for (const mode of ["week", "month", "endDate"]) {
      await page.goto(`/products/${productId}`);
      const form = await fillGuest(page);
      // «اشتراك»: تاريخ البداية والوجبة والمدة (طلب المالك 2026-12-16).
      await form.getByRole("button", { name: "📅 اشتراك" }).click();
      await pickDate(form, "تاريخ البداية", dateAfter(2));
      await form
        .getByRole("combobox", { name: "الوجبة", exact: true })
        .selectOption("lunch");
      await form
        .getByRole("combobox", { name: "طريقة تحديد المدة", exact: true })
        .selectOption(mode);
      if (mode === "endDate")
        await pickDate(form, "تاريخ النهاية (شامل)", dateAfter(8));
      await expect(form).toContainText("لا دفع أو تجديد تلقائي");
      await form
        .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
        .click();
      await expect(form.getByText("راجع طلبك قبل الإرسال")).toBeVisible();
      await form.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
      const receipt = form.getByRole("status");
      await expect(receipt).toContainText(receiptId.slice(0, 8));
      await expect(receipt).toContainText("تم إرسال طلبك للأسرة المنتجة");
      await expect(receipt).toContainText("الخطوة التالية");
      await expect(
        receipt.getByRole("link", { name: "اتصال بالأسرة المنتجة" }),
      ).toHaveAttribute("href", /^tel:\+9665\d{8}$/);
      const payload = sent.at(-1)!;
      expect(payload.productId).toBe(productId);
      expect(payload.requestKey).toMatch(/^[0-9a-f-]{36}$/);
      expect(payload).not.toHaveProperty("userId");
      if (mode === "endDate") {
        expect(payload.endDate).toBe(dateAfter(8));
        expect(payload).not.toHaveProperty("days");
      } else expect(payload.days).toBe(mode === "week" ? 7 : 30);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(sent).toHaveLength(3);
  });
  test("customer picks delivery among the family's methods and confirms the saved location", async ({
    page,
  }) => {
    await session(page, true);
    await pool!.query(
      "UPDATE jdatna.producer_profiles SET pickup=true,delivery=true WHERE id=$1",
      [producerId],
    );
    try {
      const sent: Record<string, unknown>[] = [];
      await page.route("**/api/orders", (route) => {
        sent.push(route.request().postDataJSON());
        return route.fulfill({
          status: 201,
          json: { id: receiptId, status: "pending" },
        });
      });
      await page.route("**/api/me/location", (r) =>
        r.fulfill({
          json: {
            location: {
              cityId: "unaizah",
              cityName: "عنيزة",
              regionId: "qassim",
              regionName: "منطقة القصيم",
              district: "الريان",
              lat: 26.084,
              lng: 43.993,
            },
            cities: [],
          },
        }),
      );
      await page.route("**/api/conversations**", (r) =>
        r.fulfill({ status: 201, json: { id: "c-orders" } }),
      );
      await page.goto(`/products/${productId}`);
      const form = await fillGuest(page);
      // الطريقتان متاحتان: لا اختيار مسبق، ويُطلب الاختيار.
      const pickup = form.getByRole("radio", { name: /تسليم مباشر/ });
      const delivery = form.getByRole("radio", { name: /توصيل/ });
      await expect(pickup).not.toBeChecked();
      await pickup.check();
      await expect(form).toContainText("يظهر لك موقع التسليم في «طلباتي»");
      await delivery.check();
      // العضو يؤكد موقعه المحفوظ (قرار المالك 2026-12-14)؛ التأكيد إلزامي قبل المراجعة.
      const confirm = form.getByRole("checkbox", {
        name: "نعم، هذا موقع التوصيل",
      });
      await expect(confirm).toHaveAttribute("required", "");
      await expect(form).toContainText(
        "يصل طلبك إلى موقعك المحفوظ: الريان، عنيزة، القصيم",
      );
      await confirm.check();
      await form
        .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
        .click();
      await expect(form).toContainText("توصيل — إلى: الريان، عنيزة، القصيم");
      await form.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
      await expect(form.getByRole("status")).toContainText(
        "تم إرسال طلبك للأسرة المنتجة",
      );
      expect(sent.at(-1)).toMatchObject({
        fulfillment: "delivery",
        deliveryLocation:
          "الريان، عنيزة، القصيم — https://maps.google.com/?q=26.084000,43.993000",
      });
    } finally {
      await pool!.query(
        "UPDATE jdatna.producer_profiles SET pickup=true,delivery=false WHERE id=$1",
        [producerId],
      );
    }
  });
  test("selected offer displays terms and locks its meal in the submitted payload", async ({
    page,
  }) => {
    await session(page, true);
    await page.route("**/api/offers/**", (route) =>
      route.fulfill({
        json: {
          offer: {
            id: offerId,
            productId,
            title: "عرض فطور محدد",
            price: 15,
            terms: "شرط الأسرة المنتجة الواضح",
            meal: "breakfast",
          },
        },
      }),
    );
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/orders", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: receiptId, status: "pending" },
      });
    });
    await page.goto(`/products/${productId}?offer=${offerId}`);
    const form = await fillGuest(page);
    await expect(form).toContainText("عرض فطور محدد");
    await expect(form).toContainText("شرط الأسرة المنتجة الواضح");
    await expect(
      form.getByRole("combobox", { name: "الوجبة", exact: true }),
    ).toHaveValue("breakfast");
    await expect(
      form.getByRole("combobox", { name: "الوجبة", exact: true }),
    ).toBeDisabled();
    await form
      .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
      .click();
    await expect(form.getByText("راجع طلبك قبل الإرسال")).toBeVisible();
    await form.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
    await expect(form.getByRole("status")).toContainText(receiptId.slice(0, 8));
    expect(sent[0]).toMatchObject({ offerId, meal: "breakfast" });
  });
  for (const repeated of [false, true])
    test(
      repeated
        ? "repeated offer query fails closed"
        : "inaccessible offer fails closed",
      async ({ page }) => {
        await session(page, true);
        await page.route("**/api/offers/**", (route) =>
          route.fulfill({ status: 404, json: { error: "العرض غير متاح" } }),
        );
        let sent = 0;
        await page.route("**/api/orders", (route) => {
          sent++;
          return route.fulfill({
            status: 500,
            json: { error: "Unexpected submit" },
          });
        });
        await page.goto(
          `/products/${productId}?offer=${offerId}${repeated ? "&offer=" + randomUUID() : ""}`,
        );
        const form = page.getByRole("region", { name: "طلب المنتج" });
        await expect(form.getByRole("alert")).toContainText("العرض غير متاح");
        await expect(
          form.getByRole("button", { name: "مراجعة الطلب قبل الإرسال" }),
        ).toBeDisabled();
        expect(sent).toBe(0);
      },
    );
  test("member history preserves agreement pricing and reorder opens a fresh reviewed draft", async ({
    page,
  }) => {
    await session(page, true);
    let posts = 0;
    await page.route("**/api/orders", (route) => {
      if (route.request().method() !== "GET") {
        posts++;
        return route.fulfill({
          status: 500,
          json: { error: "Unexpected submit" },
        });
      }
      return route.fulfill({
        json: {
          orders: [
            {
              id: receiptId,
              productId,
              snapshot: {
                productName: "طبق قديم",
                producerName: "أسرة الاختبار",
                unit: "وجبة",
                price: 99,
                offer: { label: "عرض بالاتفاق", price: null },
              },
              name: "عميل",
              phone: "+966500000001",
              quantity: 2,
              meal: "lunch",
              days: 30,
              startDate: "2026-01-01",
              endDate: "2026-01-30",
              notes: "ملاحظة قديمة",
              status: "completed",
            },
          ],
        },
      });
    });
    await page.route("**/api/orders/*/reorder", (route) =>
      route.fulfill({
        json: {
          productId,
          productName,
          quantity: 2,
          meal: "lunch",
          days: 30,
          notes: "ملاحظة قديمة",
        },
      }),
    );
    await page.goto("/orders");
    await expect(page.locator("article")).toContainText(
      "السعر عند الإرسال: بالاتفاق",
    );
    await expect(page.locator("article")).not.toContainText("99 ر.س");
    await page
      .getByRole("button", { name: "إعداد طلب جديد من المنتج" })
      .click();
    const form = page.getByRole("region", { name: "طلب المنتج" });
    await expect(
      form.getByRole("heading", {
        name: `وجبة ${productName}`,
      }),
    ).toBeVisible();
    await expect(form.locator('input[name="startDate"]')).toHaveValue("");
    await expect(form.getByLabel("عدد الأيام", { exact: true })).toHaveValue(
      "30",
    );
    await expect(
      form.getByRole("combobox", { name: "الوجبة", exact: true }),
    ).toHaveValue("lunch");
    await expect(
      page.getByRole("link", {
        name: "راجع المنتج والسعر الحالي قبل إرسال المسودة",
      }),
    ).toHaveAttribute("href", `/products/${productId}`);
    await expect(form).not.toContainText("عرض بالاتفاق");
    expect(posts).toBe(0);
  });
});
