import { test, expect, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("jdatna:family-welcome", "1");
    } catch {}
  });
});

async function family(page: Page, certificate: unknown, total: number) {
  const user = {
    id: "cert-family",
    name: "مطبخ أم سعد",
    phone: "+966500000041",
    role: "producer",
  };
  await page.route("**/api/session", (r) =>
    r.fulfill({ json: { user, registrationOpen: false } }),
  );
  await page.route("**/api/producer/status", (r) =>
    r.fulfill({ json: { state: null, slug: "um-saad" } }),
  );
  await page.route("**/api/producer/profile", (r) =>
    r.fulfill({
      json: {
        profile: { name: user.name, phone: user.phone, status: "approved" },
        categories: [],
        cities: [],
      },
    }),
  );
  await page.route("**/api/producer/certificate", (r) =>
    r.fulfill({
      json: {
        certificate,
        progress: { total, allFive: true, needed: 10 },
        how: "تصدر شهادة «أسرة مميزة» تلقائيًا عند حصول أسرتك على 10 تقييمات كلها 5 نجوم.",
      },
    }),
  );
}

test("a family sees its progress toward the distinguished-family certificate", async ({
  page,
}) => {
  await family(page, null, 7);
  await page.goto("/dashboard");
  const card = page.getByRole("region", { name: /شهادة «أسرة مميزة»/ });
  await expect(card).toContainText("7 من 10");
  await expect(card).toContainText("كلها 5 نجوم");
  await expect(card.getByRole("link")).toHaveCount(0);
});

test("a family with a certificate opens it from its dashboard", async ({
  page,
}) => {
  const id = "33333333-3333-4333-8333-333333333333";
  await family(page, { id, issuedAt: "2026-11-11T08:00:00.000Z" }, 10);
  await page.goto("/dashboard");
  const card = page.getByRole("region", { name: /شهادة «أسرة مميزة»/ });
  await expect(card).toContainText("مبروك");
  await expect(
    card.getByRole("link", { name: "عرض الشهادة وتحميلها" }),
  ).toHaveAttribute("href", `/certificates/${id}`);
});

/* طلب المالك 2026-11-30: رابط الموقع بخط صغير في آخر الشهادة، والملف المحفوظ باسم الأسرة. */
test("the certificate ends with the site address and downloads under the family's name", async ({
  page,
}) => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const { Pool } = await import("pg");
  const { randomUUID } = await import("node:crypto");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const user = randomUUID();
  const family = randomUUID();
  const id = randomUUID();
  try {
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
      )
    ).rows[0].id;
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة',$2,'producer',now())",
      [user, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الشهادة',$4,$5,'approved')",
      [family, user, `cert-${family}`, city, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.certificates(id,producer_id,family_name,ratings_count) VALUES($1,$2,'أسرة الشهادة',10)",
      [id, family],
    );
    await page.goto(`/certificates/${id}`);
    const art = page.locator("article").first();
    await expect(art).toContainText("أسرة الشهادة");
    await expect(art).toContainText("jdtna.sa");
    // اسم الملف يأخذه المتصفح من عنوان الصفحة وقت الطباعة.
    await page.evaluate(() => {
      (window as unknown as { printed: string }).printed = "";
      window.print = () => {
        (window as unknown as { printed: string }).printed = document.title;
      };
    });
    await page
      .getByRole("button", {
        name: "تحميل الشهادة باسم الأسرة (PDF) أو طباعتها",
      })
      .click();
    expect(
      await page.evaluate(
        () => (window as unknown as { printed: string }).printed,
      ),
    ).toBe("شهادة تميز - أسرة الشهادة");
  } finally {
    await pool.query("DELETE FROM jdatna.certificates WHERE id=$1", [id]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
      family,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [user]);
    await pool.end();
  }
});
