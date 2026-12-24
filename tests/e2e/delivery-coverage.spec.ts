import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/** مناطق التوصيل في تفاصيل المنتج، واختيار منطقة العميل، والاعتذار خارجها (قرار المالك 2026-12-07). */
/**
 * موقع العميل المحفوظ (قرار المالك 2026-12-14): العضو يؤكد موقعه المحفوظ في الطلب بدل كتابته،
 * فيُفحص نطاق الأسرة بإحداثياته.
 */
async function savedAt(page: Page, lat: number, lng: number) {
  await page.route("**/api/me/location", (r) =>
    r.fulfill({
      json: {
        location: {
          cityId: "x",
          cityName: "مدينتي",
          regionId: "x",
          regionName: "منطقتي",
          district: "حيي",
          lat,
          lng,
        },
        cities: [],
      },
    }),
  );
}

test.describe("delivery coverage on the product page", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const userId = randomUUID(),
    producerId = randomUUID(),
    productId = randomUUID();
  const productName = "مرقوق اختبار التغطية";
  const familyName = "أسرة اختبار التغطية";
  let pool: Pool | undefined,
    started = false,
    city: { id: string; name: string };
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    const name = (await pool.query("SELECT current_database() AS name")).rows[0]
      .name as string;
    expect(name.startsWith("jdatna_test_")).toBe(true);
    city = (
      await pool.query(
        "SELECT c.id,c.name FROM jdatna.cities c JOIN jdatna.coverage_nodes n ON n.city_id=c.id ORDER BY c.id LIMIT 1",
      )
    ).rows[0];
    started = true;
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'اختبار التغطية',$2,'producer',now())",
      [userId, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,delivery,pickup) VALUES($1,$2,$3,$4,$5,$6,'approved',true,false)",
      [
        producerId,
        userId,
        "coverage-" + producerId,
        familyName,
        city.id,
        phone,
      ],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,$3,'منتج معزول لاختبار التغطية',25,'طبق','available')",
      [productId, producerId, productName],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_coverage(producer_id,node_id) VALUES($1,$2)",
      [producerId, "city:" + city.id],
    );
  });
  test.afterAll(async () => {
    try {
      if (pool && started) {
        await pool.query(
          "DELETE FROM jdatna.producer_coverage WHERE producer_id=$1",
          [producerId],
        );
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

  test("details name the coverage areas; outside areas get the apology, inside areas order", async ({
    page,
  }, info) => {
    await page.route("**/api/session", (route) =>
      route.fulfill({
        json: {
          user: {
            id: randomUUID(),
            name: "عميل اختبار",
            phone: "+966500000001",
            role: "customer",
          },
          registrationOpen: false,
        },
      }),
    );
    await savedAt(page, 18.2164, 42.5053);
    const sent: Record<string, unknown>[] = [];
    await page.route("**/api/orders", (route) => {
      sent.push(route.request().postDataJSON());
      return route.fulfill({
        status: 201,
        json: { id: randomUUID(), status: "pending" },
      });
    });
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const facts = page.locator(".product-facts");
    await expect(facts).toContainText(`التوصيل إلى: `);
    await expect(facts).toContainText(city.name);
    await expect(facts).not.toContainText("داخل نطاق التغطية");
    // رقم المنتج في التفاصيل.
    await expect(page.getByTestId("product-no")).toContainText(
      /رقم المنتج\s*\d+/,
    );
    // لقطة للمراجعة فقط: الحركة مطفأة حتى لا تنتظر «ثبات» العنصر حتى تنتهي المهلة.
    await facts.screenshot({
      path: info.outputPath("coverage-facts.png"),
      animations: "disabled",
    });

    const form = page.getByRole("region", { name: "طلب المنتج" });
    const area = form.getByRole("combobox", { name: "منطقتك" });
    await expect(area).toBeVisible();
    await expect(form.getByTestId("order-location")).toContainText(
      "يصل طلبك إلى موقعك المحفوظ",
    );
    await area.selectOption("other");
    const apology = form.getByTestId("order-outside");
    await expect(apology.locator("p")).toHaveText(
      "نعتذر، التوصيل لا يتوافق مع منطقتك.. شكرًا لثقتك",
    );
    await expect(
      apology.getByRole("button", {
        name: "بإمكانك مراسلة الأسرة لإمكانية التوصيل",
      }),
    ).toBeVisible();
    // الاعتذار بدل زر الطلب.
    const review = form.getByRole("button", {
      name: "مراجعة الطلب قبل الإرسال",
    });
    await expect(review).toHaveCount(0);
    await apology.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("coverage-outside.png"),
    });

    await area.selectOption("city:" + city.id);
    await expect(apology).toHaveCount(0);
    await form.getByRole("checkbox", { name: "نعم، هذا موقع التوصيل" }).check();
    await review.click();
    await expect(form).toContainText(city.name);
    await form.getByRole("button", { name: "تأكيد وإرسال الطلب" }).click();
    await expect(form.getByRole("status")).toContainText(
      "تم إرسال طلبك للأسرة المنتجة",
    );
    expect(sent.at(-1)).toMatchObject({
      fulfillment: "delivery",
      deliveryArea: "city:" + city.id,
    });
  });

  test("outside the areas the customer can message the family with a suggested text", async ({
    page,
  }) => {
    await page.route("**/api/session", (route) =>
      route.fulfill({
        json: {
          user: {
            id: randomUUID(),
            name: "عميل اختبار",
            phone: "+966500000001",
            role: "customer",
          },
          registrationOpen: false,
        },
      }),
    );
    await savedAt(page, 18.2164, 42.5053);
    const conversation = randomUUID();
    await page.route("**/api/conversations", (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 201, json: { id: conversation } })
        : route.fallback(),
    );
    let sentMessage: { body?: string } | undefined;
    await page.route(`**/api/conversations/${conversation}`, (route) => {
      if (route.request().method() === "POST") {
        sentMessage = route.request().postDataJSON();
        return route.fulfill({
          status: 201,
          json: {
            id: randomUUID(),
            body: sentMessage?.body,
            mine: true,
            createdAt: new Date().toISOString(),
          },
        });
      }
      return route.fallback();
    });
    await page.goto(`/products/${productId}`);
    await page.locator(".product-more > summary").click();
    const form = page.getByRole("region", { name: "طلب المنتج" });
    // ينتظر الموقع المحفوظ أولًا (يختار المنطقة آليًا)، ثم يغيّرها العميل إلى «غير موجودة».
    await expect(form.getByTestId("order-location")).toContainText(
      "يصل طلبك إلى موقعك المحفوظ",
    );
    await form.getByRole("combobox", { name: "منطقتك" }).selectOption("other");
    await form
      .getByRole("button", { name: "بإمكانك مراسلة الأسرة لإمكانية التوصيل" })
      .click();
    await expect(page).toHaveURL(/\/messages\?c=/);
    expect(new URL(page.url()).searchParams.get("c")).toBe(conversation);
    // الرسالة أُرسلت للأسرة فعلًا، بموقع العميل المكتوب.
    expect(sentMessage?.body).toBe(
      `السلام عليكم، أنا في منطقة حيي، مدينتي، منطقتي — https://maps.google.com/?q=18.216400,42.505300، هل يمكن توصيل طلب «${productName}»؟`,
    );
  });

  // قرار المالك 2026-12-08: عند اختيار «توصيل» يُحدَّد الموقع آليًا ويُفحص بنطاق الأسرة.
  for (const [where, point, expectInside] of [
    ["inside", { latitude: 18.2164, longitude: 42.5053 }, true],
    ["outside", { latitude: 24.7136, longitude: 46.6753 }, false],
  ] as const)
    test(`choosing delivery uses the saved location and checks the family's area (${where})`, async ({
      page,
      context,
    }, info) => {
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation(point);
      await savedAt(page, point.latitude, point.longitude);
      await page.route("**/api/session", (r) =>
        r.fulfill({
          json: {
            user: {
              id: randomUUID(),
              name: "عميل اختبار",
              phone: "+966500000001",
              role: "customer",
            },
            registrationOpen: true,
          },
        }),
      );
      await page.goto(`/products/${productId}`);
      await page.locator(".product-more > summary").click();
      const form = page.getByRole("region", { name: "طلب المنتج" });
      // الأسرة توصّل فقط: «توصيل» مختار، والموقع المحفوظ يُرسل مع الطلب ويُفحص به النطاق.
      await expect(form.locator('input[name="deliveryLocation"]')).toHaveValue(
        new RegExp(String(point.latitude).slice(0, 5)),
      );
      if (expectInside) {
        // أبها ضمن منطقة عسير: يُختار نطاق الأسرة تلقائيًا ويُؤكَّد.
        await expect(
          form.getByRole("combobox", { name: "منطقتك" }),
        ).toHaveValue("city:" + city.id);
        await expect(form.getByTestId("order-inside")).toContainText(
          "موقعك ضمن نطاق توصيل الأسرة",
        );
        await form.getByTestId("order-inside").scrollIntoViewIfNeeded();
        await page.screenshot({ path: info.outputPath("order-inside.png") });
      } else {
        // الرياض خارج مناطق الأسرة: اعتذار بدل زر الطلب، ومعه مراسلة الأسرة.
        await expect(form.getByTestId("order-outside")).toBeVisible();
        await expect(
          form.getByRole("button", { name: "مراجعة الطلب قبل الإرسال" }),
        ).toHaveCount(0);
      }
    });
});
