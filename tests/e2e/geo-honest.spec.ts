import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * صدق النطاق الجغرافي (خطة التحسين، 2026-12-15): المدن التي فيها أسرة ظاهرة لها منتج معروض تظهر
 * أولًا، والبقية تحت «قريبًا» غير قابلة للاختيار، فلا تبدو التغطية وطنية وهي ليست كذلك.
 * الاختبار يضيف أسرته ويحذفها، فلا يتأثر بما تضيفه الاختبارات الأخرى في الوقت نفسه.
 */
test("a city with a listed family is selectable, a family with no products does not open its city", async ({
  page,
}) => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  // مدينتان بلا أي أسرة ظاهرة الآن: واحدة تُضاف لها أسرة بمنتج، والأخرى أسرة بلا منتج.
  const free = (
    await pool.query<{ id: string }>(
      `SELECT c.id FROM jdatna.cities c WHERE NOT EXISTS(
         SELECT 1 FROM jdatna.producer_profiles p WHERE p.city_id=c.id) ORDER BY c.id LIMIT 2`,
    )
  ).rows.map((r) => r.id);
  test.skip(free.length < 2, "no free cities in this database");
  const [withProduct, withoutProduct] = free;
  const ids = { users: [] as string[], producers: [] as string[] };
  async function family(city: string, product: boolean) {
    const [user, producer] = [randomUUID(), randomUUID()];
    const phone =
      "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'أسرة المدينة',$2,'producer',now())",
      [user, phone],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status,pickup) VALUES($1,$2,$3,'أسرة المدينة',$4,$5,'approved',true)",
      [producer, user, "geo-" + producer, city, phone],
    );
    if (product)
      await pool.query(
        "INSERT INTO jdatna.products(id,producer_id,name,description,price,unit,status) VALUES($1,$2,'طبق المدينة','',10,'طبق','available')",
        [randomUUID(), producer],
      );
    ids.users.push(user);
    ids.producers.push(producer);
  }
  try {
    await family(withProduct, true);
    await family(withoutProduct, false);
    await page.goto("/");
    const city = page.getByRole("combobox", { name: "المدينة" }).first();
    await expect(city.locator(`option[value="${withProduct}"]`)).toBeEnabled();
    const soon = city.locator(
      `optgroup[label="قريبًا"] option[value="${withoutProduct}"]`,
    );
    await expect(soon).toBeDisabled();
  } finally {
    await pool.query("DELETE FROM jdatna.products WHERE producer_id=ANY($1)", [
      ids.producers,
    ]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=ANY($1)", [
      ids.producers,
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [ids.users]);
    await pool.end();
  }
});
