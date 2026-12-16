import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { pickDate } from "./date-parts";

/**
 * موقع العميل المحفوظ (قرار المالك 2026-12-13): صفحة المنتج تفحص التوصيل تلقائيًا به بلا خريطة،
 * ومن لم يحدد موقعه يختار المنطقة والمدينة والحي ويثبّت نقطته فيُحفظ. ويُرسل من المحادثة.
 * المنتج في قاعدة الاختبار، والجلسة والموقع والفحص محاكاة.
 */
const city = {
  id: "riyadh",
  name: "الرياض",
  regionId: "riyadh",
  regionName: "منطقة الرياض",
};
const saved = {
  cityId: "riyadh",
  cityName: "الرياض",
  regionId: "riyadh",
  regionName: "منطقة الرياض",
  district: "الملقا",
  lat: 24.81,
  lng: 46.61,
};

async function asCustomer(page: Page) {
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
}

test.describe("saved delivery location on the product page", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const userId = randomUUID(),
    producerId = randomUUID(),
    productId = randomUUID();
  let pool: Pool;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة الموقع',$2,'producer',now())",
      [userId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,delivery) VALUES($1,$2,$3,'أسرة الموقع','riyadh',$4,'approved',true)",
      [producerId, userId, "loc-" + producerId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق الموقع','',20,'طبق','available')",
      [productId, producerId],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.products WHERE id=$1", [productId]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      producerId,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [userId]);
    await pool.end();
  });

  test("a saved location checks delivery automatically, without a map", async ({
    page,
  }) => {
    await asCustomer(page);
    await page.route("**/api/me/location", (r) =>
      r.fulfill({ json: { location: saved, cities: [city] } }),
    );
    let checked: unknown;
    await page.route("**/api/coverage/check", (r) => {
      checked = r.request().postDataJSON();
      return r.fulfill({
        json: { covered: true, hasZones: true, zone: "شمال الرياض", fee: 10 },
      });
    });
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const box = page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" });
    await expect(
      box.getByText("موقعك المحفوظ: الملقا، الرياض، الرياض"),
    ).toBeVisible();
    await expect(
      box.getByText(/ضمن منطقة التوصيل «شمال الرياض»/),
    ).toBeVisible();
    expect(checked).toMatchObject({ lat: 24.81, lng: 46.61 });
    // لا خريطة في صفحة المنتج (قرار المالك 2026-12-14)، والتعديل من «معلوماتي».
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
    await expect(
      box.getByRole("link", { name: "تغيير موقعي" }),
    ).toHaveAttribute("href", "/me#my-location");
    await expect(
      page.getByRole("region", { name: "📍 حدد موقع التوصيل" }),
    ).toHaveCount(0);
  });

  test("a guest sees no map, only an invitation to sign in", async ({
    page,
  }) => {
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const box = page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" });
    await expect(box.getByRole("link", { name: "سجّل الدخول" })).toBeVisible();
    await expect(page.locator(".leaflet-container")).toHaveCount(0);
  });

  test("first visit without a location: the prompt asks for it once and saves it", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation({ latitude: 24.75, longitude: 46.7 });
    await asCustomer(page);
    let put: Record<string, unknown> | undefined;
    await page.route("**/api/me/location", (r) => {
      if (r.request().method() === "PUT") {
        put = r.request().postDataJSON();
        return r.fulfill({
          json: {
            location: { ...saved, district: "النرجس", lat: 24.75, lng: 46.7 },
          },
        });
      }
      return r.fulfill({ json: { location: null, cities: [city] } });
    });
    await page.route("**/api/coverage/check", (r) =>
      r.fulfill({ json: { covered: false, hasZones: true } }),
    );
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const box = page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" });
    await expect(box.getByRole("link", { name: "حدد موقعي" })).toBeVisible();
    await expect(box.locator(".leaflet-container")).toHaveCount(0);
    const prompt = page.getByRole("region", { name: "📍 حدد موقع التوصيل" });
    await expect(prompt).toBeVisible();
    await prompt.getByRole("button", { name: "حدد الآن" }).click();
    await prompt
      .getByRole("combobox", { name: "المنطقة" })
      .selectOption("riyadh");
    await prompt
      .getByRole("combobox", { name: "المدينة" })
      .selectOption("riyadh");
    await prompt.getByRole("textbox", { name: "الحي" }).fill("النرجس");
    await prompt.getByRole("button", { name: "استخدم موقعي الحالي" }).click();
    await prompt.getByRole("button", { name: "حفظ موقعي" }).click();
    await expect(prompt).toHaveCount(0);
    expect(put).toEqual({
      city: "riyadh",
      district: "النرجس",
      lat: 24.75,
      lng: 46.7,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  test("«later» hides the prompt for this visit", async ({ page }) => {
    await asCustomer(page);
    await page.route("**/api/me/location", (r) =>
      r.fulfill({ json: { location: null, cities: [city] } }),
    );
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const prompt = page.getByRole("region", { name: "📍 حدد موقع التوصيل" });
    await prompt.getByRole("button", { name: "لاحقًا" }).click();
    await expect(prompt).toHaveCount(0);
    await page.reload();
    // فتح «تفاصيل» بعد اكتمال تحميل الصفحة (قد يسبق الضغطُ التهيئة).
    await expect(async () => {
      const more = page.locator(".product-more");
      if ((await more.getAttribute("open")) === null)
        await more.locator("summary").click();
      await expect(
        page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" }),
      ).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(prompt).toHaveCount(0);
  });

  test("ordering with delivery: confirm the saved location, it goes with the order and to the chat", async ({
    page,
  }) => {
    await asCustomer(page);
    await page.route("**/api/me/location", (r) =>
      r.fulfill({ json: { location: saved, cities: [city] } }),
    );
    await page.route("**/api/coverage/check", (r) =>
      r.fulfill({ json: { covered: true, hasZones: false } }),
    );
    let order: Record<string, unknown> | undefined;
    await page.route("**/api/orders", (r) => {
      if (r.request().method() !== "POST") return r.fallback();
      order = r.request().postDataJSON();
      return r.fulfill({ status: 201, json: { id: randomUUID() } });
    });
    let chat: { body?: string } | undefined;
    await page.route("**/api/conversations", (r) =>
      r.request().method() === "POST"
        ? r.fulfill({ status: 201, json: { id: "c-loc" } })
        : r.fallback(),
    );
    await page.route("**/api/conversations/c-loc", (r) => {
      chat = r.request().postDataJSON();
      return r.fulfill({ status: 201, json: {} });
    });
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const form = page.getByRole("region", { name: "طلب المنتج" });
    await form.getByRole("radio", { name: "توصيل (لموقعي)" }).check();
    const where = form.getByTestId("order-location");
    await expect(
      where.getByText("يصل طلبك إلى موقعك المحفوظ: الملقا، الرياض، الرياض"),
    ).toBeVisible();
    await expect(where.locator(".leaflet-container")).toHaveCount(0);
    await where
      .getByRole("checkbox", { name: "نعم، هذا موقع التوصيل" })
      .check();
    await form
      .getByRole("button", { name: "مراجعة الطلب قبل الإرسال" })
      .click();
    await page.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
    await expect
      .poll(() => order?.deliveryLocation ?? "")
      .toContain("https://maps.google.com/?q=24.810000,46.610000");
    await expect
      .poll(() => chat?.body ?? "")
      .toContain("الملقا، الرياض، الرياض");
  });

  test("ordering: «edit location» opens the picker, and the order waits until it is saved", async ({
    page,
  }) => {
    await asCustomer(page);
    await page.route("**/api/me/location", (r) =>
      r.fulfill({ json: { location: saved, cities: [city] } }),
    );
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const form = page.getByRole("region", { name: "طلب المنتج" });
    await form.getByRole("radio", { name: "توصيل (لموقعي)" }).check();
    const where = form.getByTestId("order-location");
    await where.getByRole("button", { name: "تعديل الموقع" }).click();
    await expect(where.getByRole("combobox", { name: "المدينة" })).toHaveValue(
      "riyadh",
    );
    await expect(where.getByRole("textbox", { name: "الحي" })).toHaveValue(
      "الملقا",
    );
    await where.getByRole("button", { name: "إلغاء" }).click();
    await expect(
      where.getByRole("checkbox", { name: "نعم، هذا موقع التوصيل" }),
    ).toBeVisible();
  });
});

test("the customer sends the saved location to the family from the chat", async ({
  page,
}) => {
  const id = "44444444-4444-4444-8444-444444444444";
  await page.addInitScript(() =>
    sessionStorage.setItem("jdatna:family-welcome", "1"),
  );
  await asCustomer(page);
  await page.route("**/api/producer/status", (r) =>
    r.fulfill({ json: { state: null } }),
  );
  await page.route("**/api/me/location", (r) =>
    r.fulfill({ json: { location: saved, cities: [city] } }),
  );
  let sent: { body?: string } | undefined;
  await page.route("**/api/conversations", (r) =>
    r.fulfill({ json: { conversations: [] } }),
  );
  await page.route(`**/api/conversations/${id}**`, (r) => {
    if (r.request().method() === "POST") {
      sent = r.request().postDataJSON();
      return r.fulfill({ status: 201, json: {} });
    }
    return r.fulfill({
      json: {
        conversation: {
          id,
          title: "أسرة الكليجا",
          side: "customer",
          kind: "family",
          producerSlug: "kleija",
        },
        messages: [],
      },
    });
  });
  // يُسجَّل بعد مسار المحادثة العام ليغلبه (آخر مسار مسجَّل يُطبَّق أولًا).
  await page.route(`**/api/conversations/${id}/orders`, (r) =>
    r.fulfill({
      json: {
        side: "customer",
        products: [],
        orders: [],
        rate: {
          kind: "family",
          target: "55555555-5555-4555-8555-555555555555",
        },
      },
    }),
  );
  await page.goto(`/messages?c=${id}`);
  await page.getByRole("button", { name: "📍 أرسل موقعي للأسرة" }).click();
  await expect.poll(() => sent?.body ?? "").toContain("الملقا، الرياض، الرياض");
  expect(sent?.body).toContain(
    "https://maps.google.com/?q=24.810000,46.610000",
  );
});
