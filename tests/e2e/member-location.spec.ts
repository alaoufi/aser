import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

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
    const box = page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" });
    await expect(
      box.getByText("موقعك المحفوظ: الملقا، الرياض، الرياض"),
    ).toBeVisible();
    await expect(
      box.getByText(/ضمن منطقة التوصيل «شمال الرياض»/),
    ).toBeVisible();
    await expect(box.locator(".leaflet-container")).toHaveCount(0);
    expect(checked).toMatchObject({ lat: 24.81, lng: 46.61 });
    // «تغيير موقعي» يفتح الاختيار بالقيم المحفوظة.
    await box.getByRole("button", { name: "تغيير موقعي" }).click();
    await expect(box.getByRole("combobox", { name: "المدينة" })).toHaveValue(
      "riyadh",
    );
    await expect(box.getByRole("textbox", { name: "الحي" })).toHaveValue(
      "الملقا",
    );
  });

  test("without a saved location: pick region, city, district and a point, then it is saved and checked", async ({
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
    const box = page.getByRole("region", { name: "هل توصل الأسرة لموقعك؟" });
    await expect(box.locator(".leaflet-container")).toBeVisible();
    await box.getByRole("combobox", { name: "المنطقة" }).selectOption("riyadh");
    await box.getByRole("combobox", { name: "المدينة" }).selectOption("riyadh");
    await box.getByRole("textbox", { name: "الحي" }).fill("النرجس");
    await box.getByRole("button", { name: "استخدم موقعي الحالي" }).click();
    await box.getByRole("button", { name: "حفظ موقعي" }).click();
    await expect(
      box.getByText("موقعك المحفوظ: النرجس، الرياض، الرياض"),
    ).toBeVisible();
    await expect(box.getByText(/خارج مناطق توصيل هذه الأسرة/)).toBeVisible();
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
