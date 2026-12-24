import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { openProductDetails } from "./product-details";

/**
 * 9.18.2.6 (اختيار المالك B): زر «مائدة الأسرة» في صفحة المنتج يكبر ويصير المائدة.
 * يتحقق أن الانتقال يبدأ، وأن الزر ثم المائدة يحملان الاسم family-table، وأن المائدة تصل أعلى
 * الشاشة، وأن الاسم يُزال بعد الحركة. ومع تقليل الحركة لا انتقال مكاني (مدة المجموعة 0). قاعدة اختبار معزولة فقط.
 */
test.describe("product → family table morph", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database",
  );
  const uid = randomUUID(),
    pid = randomUUID(),
    product = randomUUID(),
    slug = `table-morph-${pid}`;
  let pool: Pool;
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    const city = (
      await pool.query(
        "SELECT id FROM jdatna.cities WHERE id !~ '^[0-9a-f]{8}-' LIMIT 1",
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'table-morph',$2,'producer',now())",
      [uid, `table-morph-${uid}`],
    );
    await pool.query(
      "INSERT INTO jdatna.producer_profiles(id,user_id,slug,name,city_id,phone,status) VALUES($1,$2,$3,'أسرة الانتقال للاختبار',$4,'+966500000083','approved')",
      [pid, uid, slug, city],
    );
    await pool.query(
      "INSERT INTO jdatna.products(id,producer_id,name,description,unit,status,price) VALUES($1,$2,'جريش','fixture','صحن','available',30)",
      [product, pid],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.products WHERE producer_id=$1", [pid]);
    await pool.query("DELETE FROM jdatna.producer_profiles WHERE id=$1", [pid]);
    await pool.query("DELETE FROM jdatna.users WHERE id=$1", [uid]);
    await pool.end();
  });

  test("the button morphs into the table, which lands at the top", async ({
    page,
  }) => {
    await page.goto(`/products/${product}`);
    await openProductDetails(page);
    // نسجّل الأسماء التي التقطها المتصفح في بداية الانتقال وبعد تحديث الصفحة.
    await page.evaluate(() => {
      const w = window as unknown as { __vt: string[] };
      w.__vt = [];
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => Promise<void>) => {
        w.__vt.push(
          `old:${document.querySelector<HTMLElement>(".family-table-link")?.style.viewTransitionName}`,
        );
        return start(async () => {
          await update();
          w.__vt.push(
            `new:${document.getElementById("family-table")?.style.viewTransitionName}`,
          );
        });
      }) as typeof document.startViewTransition;
    });
    await page.locator(".family-table-link").click();
    await expect(page).toHaveURL(
      new RegExp(`/producers/${slug}#family-table$`),
    );
    const table = page.locator("#family-table");
    await expect(table).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __vt: string[] }).__vt),
      )
      .toEqual(["old:family-table", "new:family-table"]);
    // بعد الحركة يُزال الاسم، والمائدة في أعلى الشاشة تحت الرأس.
    await expect
      .poll(() => table.evaluate((e) => e.style.viewTransitionName))
      .toBe("");
    const top = await table.evaluate((e) => e.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    // تحت الرأس وأي شريط تنبيه يظهر للزائر الجديد (الموقع، الإشعارات)، فلا يُقاس برقم ثابت: النصف الأعلى.
    expect(top).toBeLessThan(page.viewportSize()!.height / 2);
  });

  test("with reduced motion the table fades in place instead of moving", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/products/${product}`);
    await openProductDetails(page);
    // نسجّل مدة حركة مجموعة المائدة أثناء الانتقال: 0 تعني أنها لا تتحرك مكانيًا.
    await page.evaluate(() => {
      const w = window as unknown as { __move: number[] };
      w.__move = [];
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((...a: Parameters<typeof start>) => {
        const t = start(...a);
        t.ready.then(() => {
          for (const an of document.getAnimations())
            if (
              (an.effect as KeyframeEffect | null)?.pseudoElement ===
              "::view-transition-group(family-table)"
            )
              w.__move.push(
                Number(an.effect?.getComputedTiming().duration ?? -1),
              );
        });
        return t;
      }) as typeof document.startViewTransition;
    });
    await page.locator(".family-table-link").click();
    await expect(page).toHaveURL(
      new RegExp(`/producers/${slug}#family-table$`),
    );
    await expect(page.locator("#family-table")).toBeVisible();
    const moves = await page.evaluate(
      () => (window as unknown as { __move: number[] }).__move,
    );
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((d) => d === 0)).toBe(true);
  });
});
