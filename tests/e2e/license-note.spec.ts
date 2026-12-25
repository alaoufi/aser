import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * شرح شارة «مرخّصة» في صفحة الأسرة (مراجعة 2026-12-25): معناها وحدودها وإرشاد قبل التحويل، لمن رخصته
 * سارية فقط. الأسرة التي انتهت رخصتها لا يظهر لها الشرح.
 */
test.describe("license badge explanation on the family page", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database",
  );
  let pool: Pool;
  const ids: { owner: string; family: string; slug: string }[] = [];
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  async function family(expires: string) {
    const owner = randomUUID(),
      id = randomUUID(),
      doc = randomUUID();
    const slug = "lic-note-" + id;
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' ORDER BY id LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة',$2,'producer',now())",
      [owner, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الرخصة',$4,$5,'approved')",
      [id, owner, slug, city, phone()],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,'producer_certificate',$3,'image/jpeg',10)",
      [doc, owner, "test/" + doc],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_verifications(id,producer_id,document_id,document_type,decision,document_expires_at) VALUES($1,$2,$3,'producer_certificate','approved',$4)",
      [randomUUID(), id, doc, expires],
    );
    ids.push({ owner, family: id, slug });
    return slug;
  }
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
  });
  test.afterAll(async () => {
    for (const x of ids) {
      await pool.query(
        "DELETE FROM jdatna.producer_verifications WHERE producer_id=$1",
        [x.family],
      );
      await pool.query(
        "DELETE FROM jdatna.producer_documents WHERE user_id=$1",
        [x.owner],
      );
      await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [
        x.family,
      ]);
      await pool.query("DELETE FROM jdatna.users WHERE id=$1", [x.owner]);
    }
    await pool.end();
  });

  test("a licensed family explains the badge; an expired one does not", async ({
    page,
  }) => {
    await page.goto(`/producers/${await family("2099-12-31")}`);
    await expect(page.locator("h1 .license-badge")).toContainText("مرخّصة");
    const note = page.locator(".license-note");
    await expect(note).toContainText("لا تعني ضمان الموقع للطلب");
    await expect(note).toContainText("قبل أي تحويل");
    await page.goto(`/producers/${await family("2020-01-01")}`);
    await expect(page.locator("h1 .license-badge")).toContainText(
      "تحتاج تجديد",
    );
    await expect(page.locator(".license-note")).toHaveCount(0);
  });
});
