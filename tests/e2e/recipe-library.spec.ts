import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { answerConfirm, clickAndConfirm } from "./confirm";

/**
 * المكتبة (طلب المالك 2026-12-20، قاعدة اختبار معزولة): «كل الطبخات» لكل الأعضاء قائمة مرقّمة بترتيب يختاره الزائر،
 * وتعديل الطبخة لكاتبها فقط مع تأكيد قبل الحفظ؛ المنشورة تبقى منشورة ويصل الإدارة تنبيه، والمرفوضة تعود للمراجعة.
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
  const catParent = `tp${tag}`,
    catChild = `tc${tag}`;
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
    // قسم رئيسي وفرعي للفلتر: «بامية» في الفرعي و«جريش» في الرئيسي، و«أرز» بلا تصنيف.
    await pool.query(
      "INSERT INTO jdatna.categories(id,name,slug,icon) VALUES($1,$2,$1,'✦')",
      [catParent, `أطباق ${tag}`],
    );
    await pool.query(
      "INSERT INTO jdatna.categories(id,name,slug,icon,parent_id) VALUES($1,$2,$1,'✦',$3)",
      [catChild, `مطبوخ ${tag}`, catParent],
    );
    await pool.query("UPDATE jdatna.recipes SET category_id=$2 WHERE id=$1", [
      ids[1],
      catChild,
    ]);
    await pool.query("UPDATE jdatna.recipes SET category_id=$2 WHERE id=$1", [
      ids[2],
      catParent,
    ]);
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
    await pool.query("DELETE FROM jdatna.admin_inbox WHERE tag=ANY($1)", [
      ids.flatMap((id) => ["recipe:" + id, "recipe-edit:" + id]),
    ]);
    await pool.query("DELETE FROM jdatna.recipes WHERE id=ANY($1)", [ids]);
    await pool.query("DELETE FROM jdatna.categories WHERE id=$1", [catChild]);
    await pool.query("DELETE FROM jdatna.categories WHERE id=$1", [catParent]);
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
    (await page.locator(".recipes-list .recipe-row strong").allTextContents())
      .filter((t) => t.endsWith(tag))
      .map((t) => t.split(" ")[0]);

  // البحث الفوري (طلب المالك 2026-12-23): بلا زر «ابحث»، والنتائج تتحدث مع الكتابة والمؤشر باقٍ في الخانة.
  test("results update while typing, with no search button, keeping sort and category", async ({
    page,
  }) => {
    await page.goto("/recipes?sort=title");
    const form = page.getByRole("search");
    await expect(form.getByRole("button")).toHaveCount(0);
    const box = form.getByRole("searchbox");
    await expect.poll(() => order(page)).toEqual(["أرز", "بامية", "جريش"]);
    await box.click();
    await box.pressSequentially("بامي", { delay: 40 });
    await expect.poll(() => order(page)).toEqual(["بامية"]);
    await expect(page).toHaveURL(/q=%D8%A8%D8%A7%D9%85%D9%8A/);
    await expect(page).toHaveURL(/sort=title/);
    // المؤشر ما زال في الخانة ويكمل الكتابة دون نقرة.
    await expect(box).toBeFocused();
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    await expect.poll(() => order(page)).toEqual(["أرز", "بامية", "جريش"]);
    await expect(page).not.toHaveURL(/q=/);
    // التصنيف يبقي الكلمة: «جريش» في الرئيسي، وبحث «بامية» فيه لا يجد شيئًا.
    await box.fill(tag);
    await expect.poll(() => order(page)).toEqual(["أرز", "بامية", "جريش"]);
    await page
      .getByRole("combobox", { name: "التصنيف", exact: true })
      .selectOption(catParent);
    await expect.poll(() => order(page)).toEqual(["بامية", "جريش"]);
    await expect(page).toHaveURL(new RegExp(`q=${tag}`));
    await expect(box).toHaveValue(tag);
  });

  // بلاغ المالك 2026-12-23: الصفحة أعرض من الشاشة بسبب قائمة التصنيفات الطويلة.
  test("the library fits the screen with long section names and long words", async ({
    page,
    context,
    baseURL,
  }) => {
    const longCat = `lc${tag}`;
    await pool.query(
      "INSERT INTO jdatna.categories(id,name,slug,icon,parent_id) VALUES($1,$2,$1,'✦',$3)",
      [
        longCat,
        `الجريش والقرصان والمرقوق والمطازيز والمراصيع والحنيني ${tag}`,
        catParent,
      ],
    );
    await pool.query(
      "UPDATE jdatna.recipes SET category_id=$2, author_name=$3 WHERE id=$1",
      [ids[0], longCat, "webtestaccountwithaverylongnamewithoutspaces"],
    );
    try {
      await signIn(context, baseURL, tokenA);
      await page.goto("/recipes");
      await expect(page.locator(".recipes-list")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(1);
      const width = page.viewportSize()!.width;
      for (const el of await page.locator(".recipes-sort select").all()) {
        const box = (await el.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await page.screenshot({
        path: `/tmp/claude-0/s/075405664800/scratchpad/recipes-width-${test.info().project.name}.png`,
        fullPage: false,
      });
    } finally {
      await pool.query(
        "UPDATE jdatna.recipes SET category_id=NULL, author_name='أم فهد' WHERE id=$1",
        [ids[0]],
      );
      await pool.query("DELETE FROM jdatna.categories WHERE id=$1", [longCat]);
    }
  });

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
      .locator(".recipes-list .recipe-row")
      .first()
      .evaluate((a) => getComputedStyle(a, "::before").content);
    expect(first).toContain("counter");
  });

  test("filter by category, including its sub-categories", async ({ page }) => {
    await page.goto(`/recipes?q=${tag}`);
    const cat = page.getByLabel("التصنيف");
    // الأقسام التي عليها طبخات فقط، والرئيسي يجمع عدد فرعيه.
    await expect(cat.locator(`option[value="${catParent}"]`)).toHaveText(
      `أطباق ${tag} (2)`,
    );
    await expect(cat.locator(`option[value="${catChild}"]`)).toHaveText(
      `أطباق ${tag} — مطبوخ ${tag} (1)`,
    );
    await expect(cat).toHaveValue("");
    // الاختيار يطبَّق فورًا ويبقى البحث والترتيب.
    await page.goto(`/recipes?q=${tag}&sort=title`);
    await expect(async () => {
      await page.getByLabel("التصنيف").selectOption(catChild);
      await expect(page).toHaveURL(new RegExp(`cat=${catChild}`), {
        timeout: 2000,
      });
    }).toPass({ timeout: 20_000 });
    const url = new URL(page.url());
    expect(url.searchParams.get("q")).toBe(tag);
    expect(url.searchParams.get("sort")).toBe("title");
    await expect(
      page.getByRole("heading", {
        name: `طبخات «أطباق ${tag} — مطبوخ ${tag}» (1)`,
      }),
    ).toBeVisible();
    expect(await order(page)).toEqual(["بامية"]);
    // القسم الرئيسي يعرض طبخاته وطبخات فرعه.
    await page.goto(`/recipes?q=${tag}&sort=title&cat=${catParent}`);
    expect(await order(page)).toEqual(["بامية", "جريش"]);
    await expect(
      page.locator(".recipe-row-category", { hasText: `مطبوخ ${tag}` }),
    ).toHaveCount(1);
    // «كل التصنيفات» وتصنيف مجهول يعرضان الكل.
    await page.goto(`/recipes?q=${tag}&sort=title&cat=`);
    expect(await order(page)).toEqual(["أرز", "بامية", "جريش"]);
    await page.goto(`/recipes?q=${tag}&sort=title&cat=nothing`);
    expect(await order(page)).toEqual(["أرز", "بامية", "جريش"]);
    await expect(page.getByLabel("التصنيف")).toHaveValue("");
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
    await expect(page.getByText(/تبقى منشورة بعد التعديل/)).toBeVisible();
    const name = page.getByLabel(/اسم الطبخة/);
    await expect(name).toHaveValue(titles[0]);
    // لا حقل يتجاوز عرض الشاشة (كان حقل الصور في كروم أندرويد يزيح مربع التأكيد).
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // النواقص (2026-12-20): لا تأكيد ولا حفظ، ورسالة تسمّي الحقول، وإطار أحمر تحته ما ينقصه.
    await name.fill("");
    await expect(async () => {
      await page.getByRole("button", { name: "💾 حفظ التعديل" }).click();
      await expect(page.locator("#recipe-form-error")).toBeVisible({
        timeout: 1500,
      });
    }).toPass({ timeout: 20_000 });
    await expect(page.locator(".confirm-dialog[open]")).toHaveCount(0);
    await expect(page.locator("#recipe-form-error")).toHaveText(
      "لم تُحفظ الطبخة: أكمل الحقول المحددة بالأحمر (اسم الطبخة، التصنيف)",
    );
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toBeFocused();
    await expect(page.locator("#recipe-err-title")).toHaveText(
      "اكتب اسم الطبخة",
    );
    await expect(page.locator("#recipe-err-categoryId")).toHaveText(
      "اختر تصنيفًا من القائمة",
    );
    expect(
      await name.evaluate((el) => getComputedStyle(el).borderTopColor),
    ).toBe("rgb(179, 38, 30)");
    // الكتابة في الحقل تزيل علامته.
    await name.fill(titles[0]);
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#recipe-err-title")).toHaveCount(0);
    await expect(page.getByLabel(/الاسم الذي يظهر/)).toHaveValue("أم فهد");
    await name.fill(`أرز بالدجاج ${tag}`);
    // التصنيف من أقسام الأكلات (الطبخة القديمة بلا تصنيف).
    const category = page.getByLabel("التصنيف");
    await expect(category).toHaveValue("");
    const categoryId = await category
      .locator("option")
      .nth(1)
      .getAttribute("value");
    await category.selectOption(categoryId!);
    const save = page.getByRole("button", { name: "💾 حفظ التعديل" });
    // «تراجع» لا يحفظ شيئًا.
    await clickAndConfirm(page, save, {
      yes: false,
      text: /تبقى منشورة كما هي/,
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
    await expect(page.locator(".save-toast")).toContainText(
      "تم حفظ تعديل الطبخة",
      { timeout: 20_000 },
    );
    await expect(page).toHaveURL(new RegExp(`/recipes/${ids[0]}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      `أرز بالدجاج ${tag}`,
    );
    const row = (
      await pool.query(
        "SELECT title,status,author_name,category_id FROM jdatna.recipes WHERE id=$1",
        [ids[0]],
      )
    ).rows[0];
    // قرار المالك: المنشورة تبقى منشورة، وتصل الإدارة رسالة «تم تعديل طبخة» برابطها.
    expect(row).toEqual({
      title: `أرز بالدجاج ${tag}`,
      status: "approved",
      author_name: "أم فهد",
      category_id: categoryId,
    });
    expect(
      (
        await pool.query(
          "SELECT title,body,url FROM jdatna.admin_inbox WHERE tag=$1",
          ["recipe-edit:" + ids[0]],
        )
      ).rows,
    ).toEqual([
      {
        title: "تم تعديل طبخة",
        body: `أرز بالدجاج ${tag}`,
        url: `/recipes/${ids[0]}`,
      },
    ]);
    await page.goto(`/recipes?q=${tag}`);
    await expect(
      page.getByRole("heading", { name: "كل الطبخات (3)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: new RegExp(`أرز بالدجاج ${tag}`) }),
    ).toContainText("بقلم: أم فهد");

    // المرفوضة تعود للمراجعة بعد التعديل.
    await pool.query(
      "UPDATE jdatna.recipes SET status='rejected',review_note='ناقصة' WHERE id=$1",
      [ids[0]],
    );
    const again = await page.request.patch(`/api/recipes/${ids[0]}`, {
      data: {
        title: `أرز بالدجاج ${tag}`,
        ingredients: "كوب أرز\nبصل مفروم",
        method: "يُطبخ على نار هادئة.",
        authorName: "أم فهد",
        categoryId,
      },
      headers: { Origin: baseURL ?? "http://127.0.0.1:3000" },
    });
    expect(again.status()).toBe(200);
    expect(
      (
        await pool.query(
          "SELECT status,review_note FROM jdatna.recipes WHERE id=$1",
          [ids[0]],
        )
      ).rows[0],
    ).toEqual({ status: "pending", review_note: "" });
    // تصنيف غير موجود يُرفض برسالة واضحة.
    const bad = await page.request.patch(`/api/recipes/${ids[0]}`, {
      data: {
        title: "أرز",
        ingredients: "كوب أرز",
        method: "يطبخ",
        authorName: "أم فهد",
        categoryId: "zz-none",
      },
      headers: { Origin: baseURL ?? "http://127.0.0.1:3000" },
    });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).error).toBe("اختر تصنيفًا من القائمة");
  });
});
