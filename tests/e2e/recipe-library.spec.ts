import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { answerConfirm, clickAndConfirm } from "./confirm";

/**
 * المكتبة (طلب المالك 2026-12-20، قاعدة اختبار معزولة): «كل الطبخات» لكل الأعضاء قائمة مرقّمة بترتيب يختاره الزائر،
 * وتعديل الطبخة لكاتبها فقط مع تأكيد قبل الحفظ، والمنشورة تعود للمراجعة.
 */
test.describe("recipe library list and author edit", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const a = randomUUID(),
    b = randomUUID();
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const tag = randomBytes(3).toString("hex");
  // العناوين: «ب» الأكثر مشاهدة، و«ج» الأحدث، و«أ» أولها أبجديًا.
  const titles = [`أرز ${tag}`, `بامية ${tag}`, `جريش ${tag}`];
  const tokenA = randomBytes(32).toString("hex"),
    tokenB = randomBytes(32).toString("hex");
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'منيرة',$2,'customer',now()),($3,'نورة',$4,'customer',now())",
      [a, phone(), b, phone()],
    );
    for (const [i, id] of ids.entries())
      await pool.query(
        `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,status,reviewed_at)
         VALUES($1,$2,$3,'كوب أرز\nبصل مفروم','يُطبخ على نار هادئة.',$4,'approved',now()-make_interval(hours=>$5))`,
        [id, i === 0 ? a : b, titles[i], i === 0 ? "أم فهد" : "أم خالد", 3 - i],
      );
    await pool.query(
      "INSERT INTO jdatna.recipe_counters(recipe_id,views) VALUES($1,5),($2,50),($3,1)",
      ids,
    );
    await pool.query(
      `INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES
        ($1,$2,now()+interval '1 hour'),($3,$4,now()+interval '1 hour')`,
      [sha(tokenA), a, sha(tokenB), b],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.notifications WHERE user_id=ANY($1)", [
      [a, b],
    ]);
    await pool.query("DELETE FROM jdatna.recipes WHERE id=ANY($1)", [ids]);
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=ANY($1)", [
      [a, b],
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [[a, b]]);
    await pool.end();
  });
  const signIn = (
    context: import("@playwright/test").BrowserContext,
    baseURL: string | undefined,
    token: string,
  ) =>
    context.addCookies([
      {
        name: "jdatna_session",
        value: token,
        domain: new URL(baseURL ?? "http://127.0.0.1:3000").hostname,
        path: "/",
      },
    ]);
  const order = async (page: import("@playwright/test").Page) =>
    (await page.locator(".recipes-grid .recipe-card strong").allTextContents())
      .filter((t) => t.endsWith(tag))
      .map((t) => t.split(" ")[0]);

  test("every member's recipes are listed, numbered and sortable", async ({
    page,
    context,
    baseURL,
  }) => {
    // العضو «منيرة» يرى طبخات غيره أيضًا، لا طبخاته فقط.
    await signIn(context, baseURL, tokenA);
    await page.goto(`/recipes?q=${tag}`);
    await expect(
      page.getByRole("heading", { name: "كل الطبخات (3)" }),
    ).toBeVisible();
    expect(await order(page)).toEqual(["جريش", "بامية", "أرز"]);
    const sort = page.getByLabel("الترتيب");
    await expect(sort).toHaveValue("new");
    // يتغير الترتيب فور الاختيار، ويبقى البحث.
    await expect(async () => {
      await sort.selectOption("views");
      await expect(page).toHaveURL(/sort=views/, { timeout: 2000 });
    }).toPass({ timeout: 20_000 });
    expect(new URL(page.url()).searchParams.get("q")).toBe(tag);
    await expect.poll(() => order(page)).toEqual(["بامية", "أرز", "جريش"]);
    await page.goto(`/recipes?q=${tag}&sort=title`);
    expect(await order(page)).toEqual(["أرز", "بامية", "جريش"]);
    // ترتيب غير معروف يعود للأحدث دون خطأ.
    await page.goto(`/recipes?q=${tag}&sort=drop`);
    expect(await order(page)).toEqual(["جريش", "بامية", "أرز"]);
    // الرقم ظاهر على كل بطاقة.
    const first = await page
      .locator(".recipes-grid > li")
      .first()
      .evaluate((li) => getComputedStyle(li, "::before").content);
    expect(first).toContain("counter");
  });

  test("only the author edits, after a confirmation, and it returns to review", async ({
    page,
    context,
    baseURL,
  }) => {
    // غير الكاتب: لا زر تعديل، وصفحة التعديل غير موجودة.
    await signIn(context, baseURL, tokenB);
    await page.goto(`/recipes/${ids[0]}`);
    await expect(page.locator(".recipe-section").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /تعديل الطبخة/ })).toHaveCount(
      0,
    );
    const res = await page.goto(`/recipes/${ids[0]}/edit`);
    expect(res?.status()).toBe(404);
    // PATCH من غير الكاتب مرفوض.
    const denied = await page.request.patch(`/api/recipes/${ids[0]}`, {
      data: {
        title: "عبث",
        ingredients: "كوب أرز",
        method: "يطبخ",
        authorName: "نورة",
      },
      headers: { Origin: baseURL ?? "http://127.0.0.1:3000" },
    });
    expect(denied.status()).toBe(404);

    await context.clearCookies();
    await signIn(context, baseURL, tokenA);
    await page.goto(`/recipes/${ids[0]}`);
    await page.getByRole("link", { name: "✏️ تعديل الطبخة" }).click();
    await expect(page).toHaveURL(new RegExp(`/recipes/${ids[0]}/edit$`));
    await expect(page.getByText(/تعود الطبخة للمراجعة/)).toBeVisible();
    const name = page.getByLabel(/اسم الطبخة/);
    await expect(name).toHaveValue(titles[0]);
    await expect(page.getByLabel(/الاسم الذي يظهر/)).toHaveValue("أم فهد");
    await name.fill(`أرز بالدجاج ${tag}`);
    const save = page.getByRole("button", { name: "💾 حفظ التعديل" });
    // «تراجع» لا يحفظ شيئًا.
    await clickAndConfirm(page, save, {
      yes: false,
      text: /ستختفي من المكتبة/,
    });
    expect(
      (
        await pool.query("SELECT title FROM jdatna.recipes WHERE id=$1", [
          ids[0],
        ])
      ).rows[0].title,
    ).toBe(titles[0]);
    await save.click();
    await answerConfirm(page, { text: `أرز بالدجاج ${tag}` });
    await expect(
      page.getByText("تم حفظ تعديل الطبخة، وأُرسلت للمراجعة"),
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/recipes/${ids[0]}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      `أرز بالدجاج ${tag}`,
    );
    const row = (
      await pool.query(
        "SELECT title,status,author_name FROM jdatna.recipes WHERE id=$1",
        [ids[0]],
      )
    ).rows[0];
    expect(row).toEqual({
      title: `أرز بالدجاج ${tag}`,
      status: "pending",
      author_name: "أم فهد",
    });
    // صارت بانتظار المراجعة فاختفت من القائمة العامة.
    await page.goto(`/recipes?q=${tag}`);
    await expect(
      page.getByRole("heading", { name: "كل الطبخات (2)" }),
    ).toBeVisible();
    // تُعاد للنشر لبقية الاختبار على الجهاز الآخر.
    await pool.query(
      "UPDATE jdatna.recipes SET status='approved',title=$2 WHERE id=$1",
      [ids[0], titles[0]],
    );
  });
});
