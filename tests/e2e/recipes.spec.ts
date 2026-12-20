import { expect, test, type BrowserContext } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";

/**
 * «مكتبة الطبخات» (طلب المالك 2026-12-16، قاعدة اختبار معزولة فقط):
 * العضو يضيف طبخته من النموذج ← تبقى مخفية عن العامة «بانتظار المراجعة» ← الإدارة تعتمدها ← تظهر في المكتبة
 * والبحث، باسمه الحقيقي إن اختاره، وبزرّي الطباعة والمشاركة إن سمح بهما فقط.
 */
test.describe("recipes library", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const tag = randomUUID().slice(0, 6);
  const member = randomUUID(),
    adminId = randomUUID();
  const memberToken = randomBytes(32).toString("hex"),
    site = randomBytes(32).toString("hex"),
    panel = randomBytes(32).toString("hex");
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (
        (await pool.query("SELECT current_database() AS n")).rows[0].n as string
      ).startsWith("jdatna_test_"),
    ).toBe(true);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,$2,$3,'customer',now()),($4,'مدير الطبخات',$5,'admin',now())",
      [member, `نورة ${tag}`, phone(), adminId, phone()],
    );
    await pool.query(
      `INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES
        ($1,$2,now()+interval '1 hour'),($3,$4,now()+interval '1 hour')`,
      [sha(memberToken), member, sha(site), adminId],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at,scope) VALUES($1,$2,now()+interval '1 hour','admin')",
      [sha(panel), adminId],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.recipes WHERE user_id=$1", [member]);
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=ANY($1)", [
      [member, adminId],
    ]);
    await pool.query("DELETE FROM jdatna.notifications WHERE user_id=ANY($1)", [
      [member, adminId],
    ]);
    await pool.query("DELETE FROM jdatna.admin_inbox WHERE source='recipes'");
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [member, adminId],
    ]);
    await pool.end();
  });
  const login = async (
    context: BrowserContext,
    baseURL: string | undefined,
    cookies: Record<string, string>,
  ) => {
    const domain = new URL(baseURL ?? "http://127.0.0.1:3000").hostname;
    await context.addCookies(
      Object.entries(cookies).map(([name, value]) => ({
        name,
        value,
        domain,
        path: "/",
      })),
    );
  };

  test("a member adds a recipe, it waits for review, the admin approves it, and it appears", async ({
    page,
    context,
    baseURL,
    browser,
  }) => {
    const title = `مرقوق ${tag}`;
    // الزائر: دعوة للدخول بدل زر الإضافة.
    await page.goto("/recipes");
    await expect(
      page.getByRole("link", { name: "سجّل الدخول لتضيف طبختك" }),
    ).toBeVisible();

    await login(context, baseURL, { jdatna_session: memberToken });
    await page.goto("/recipes");
    await page.getByRole("link", { name: "➕ أضف طبختك" }).click();
    await expect(page).toHaveURL(/\/recipes\/new$/);
    await page.getByLabel("اسم الطبخة").fill(title);
    // التصنيف من أقسام الأكلات نفسها (2026-12-20)، وهو مطلوب.
    const category = page.getByLabel("التصنيف");
    await expect(category.locator("option").nth(1)).toBeAttached();
    const categoryId = await category
      .locator("option")
      .nth(1)
      .getAttribute("value");
    const categoryName = await category.locator("option").nth(1).textContent();
    await category.selectOption(categoryId!);
    await page
      .getByLabel("المكونات والمقادير")
      .fill("كوبان طحين\nنصف كيلو لحم\nكوسة وباذنجان");
    await page
      .getByLabel("الطريقة", { exact: true })
      .fill("يُعجن الطحين ويُرقّ، ثم يُضاف إلى المرق ويُطهى.");
    await page.getByLabel("ملاحظات (اختياري)").fill("يُقدَّم حارًا");
    // الاسم الظاهر يُملأ من الحساب، و«اسمي الحقيقي» يثبّته.
    await expect(page.getByLabel("الاسم الذي يظهر مع الطبخة")).toHaveValue(
      `نورة ${tag}`,
    );
    await page.getByLabel("الاسم الذي يظهر مع الطبخة").fill("أم سعد");
    await page.getByLabel("أسمح بنشرها في كتاب أكلات جدتنا المطبوع").check();
    await page.getByRole("button", { name: "أرسل الطبخة للمراجعة" }).click();
    await expect(page).toHaveURL(/\/recipes\/[0-9a-f-]{36}\?sent=1$/);
    await expect(page.getByRole("status")).toContainText("وصلت طبختك");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("بقلم: أم سعد")).toBeVisible();
    // غير المعتمدة: لا طباعة ولا مشاركة بعد.
    await expect(page.getByRole("button", { name: "🖨️ طباعة" })).toHaveCount(0);
    const id = new URL(page.url()).pathname.split("/").pop()!;
    const row = (
      await pool.query(
        "SELECT status,allow_share,use_real_name,notes,category_id FROM jdatna.recipes WHERE id=$1",
        [id],
      )
    ).rows[0];
    expect(row).toEqual({
      status: "pending",
      allow_share: true,
      use_real_name: false,
      notes: "يُقدَّم حارًا",
      category_id: categoryId,
    });
    // «طبخاتي» تعرض حالتها.
    await page.goto("/recipes");
    await expect(
      page.locator(".recipes-mine li", { hasText: title }),
    ).toContainText("بانتظار المراجعة");

    // زائر آخر لا يراها قبل الاعتماد.
    const guest = await browser.newPage();
    expect((await guest.goto(`/recipes/${id}`))!.status()).toBe(404);
    await guest.goto(`/recipes?q=${encodeURIComponent(title)}`);
    await expect(guest.getByText("لا توجد طبخة بهذا البحث.")).toBeVisible();

    // الإدارة تعتمدها من «مكتبة الطبخات».
    const adminContext = await browser.newContext();
    await login(adminContext, baseURL, {
      jdatna_session: site,
      jdatna_admin: panel,
    });
    const admin = await adminContext.newPage();
    await admin.addInitScript(() => {
      sessionStorage.setItem("jdatna:pending-families-seen", "1");
    });
    await admin.goto("/admin/recipes");
    const card = admin.getByRole("article", { name: title });
    await expect(card).toContainText("كوبان طحين");
    await expect(card).toContainText("يأذن بنشرها في الكتاب");
    // التصنيف من أقسام الموقع نفسها، وتغييره من الإدارة (2026-12-20).
    const adminCat = card.getByLabel(`تصنيف ${title}`);
    await expect(adminCat).toHaveValue(categoryId!);
    await expect(
      admin
        .locator('section[aria-labelledby="recipes-admin-title"]')
        .getByRole("link", { name: "الأقسام", exact: true }),
    ).toHaveAttribute("href", "/admin/categories");
    await adminCat.selectOption("");
    await expect(admin.locator(".save-toast")).toContainText(
      "حُفظ تصنيف الطبخة",
    );
    await expect
      .poll(
        async () =>
          (
            await pool.query(
              "SELECT category_id FROM jdatna.recipes WHERE id=$1",
              [id],
            )
          ).rows[0].category_id,
      )
      .toBe(null);
    await adminCat.selectOption(categoryId!);
    await expect
      .poll(
        async () =>
          (
            await pool.query(
              "SELECT category_id FROM jdatna.recipes WHERE id=$1",
              [id],
            )
          ).rows[0].category_id,
      )
      .toBe(categoryId);
    await card.getByRole("button", { name: "اعتماد ونشر" }).click();
    await expect(card).toHaveCount(0);
    expect(
      (await pool.query("SELECT status FROM jdatna.recipes WHERE id=$1", [id]))
        .rows[0].status,
    ).toBe("approved");
    // الكاتب يصله إشعار بالاعتماد.
    expect(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM jdatna.notifications WHERE user_id=$1 AND title='نُشرت طبختك في مكتبة أكلات جدتنا'",
          [member],
        )
      ).rows[0].n,
    ).toBe(1);
    await adminContext.close();

    // الآن للجميع: في البحث بمكوّن، وفي صفحتها زرّا الطباعة والمشاركة.
    await guest.goto(`/recipes?q=${encodeURIComponent("كوسة")}`);
    // القائمة بلا صور: الطبخة والاسم والتصنيف.
    const listed = guest.getByRole("link", { name: new RegExp(title) });
    await expect(listed).toContainText("بقلم: أم سعد");
    await expect(listed.locator(".recipe-row-category")).toHaveText(
      categoryName!.split(" — ").pop()!,
    );
    await expect(listed.getByRole("img")).toHaveCount(0);
    // البحث باسم التصنيف يجدها أيضًا.
    await guest.goto(
      `/recipes?q=${encodeURIComponent(categoryName!.split(" — ").pop()!)}`,
    );
    // الانتقال بالرابط نفسه (الضغطة قبل اكتمال تحميل خادم التطوير قد تضيع).
    await guest.goto(
      (await guest
        .getByRole("link", { name: new RegExp(title) })
        .getAttribute("href"))!,
    );
    await expect(guest.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(
      guest.getByRole("heading", { name: "المكونات والمقادير" }),
    ).toBeVisible();
    await expect(guest.getByRole("heading", { name: "ملاحظات" })).toBeVisible();
    await expect(guest.getByRole("heading", { name: "فوائدها" })).toHaveCount(
      0,
    );
    await expect(guest.getByRole("button", { name: "🖨️ طباعة" })).toBeVisible();
    // زر المشاركة الكامل (2026-12-18): واتساب ونسخ الرابط وغيرها.
    // وزر «شارك الطبخة» البارز أعلى الصفحة (2026-12-19) مع الزر أسفلها.
    await expect(guest.locator(".page-share summary")).toHaveCount(2);
    await expect(
      guest.locator(".share-prominent > summary", { hasText: "شارك الطبخة" }),
    ).toBeVisible();
    expect(
      await guest.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await guest.close();
  });

  test("real name attribution; print and share for every published recipe", async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000);
    const id = randomUUID();
    await pool.query(
      `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,use_real_name,allow_share,status,reviewed_at)
       VALUES($1,$2,$3,'رز ولحم','يُطبخ على نار هادئة','اسم مستعار',true,false,'approved',now())`,
      [id, member, `كبسة ${tag}`],
    );
    await page.goto(`/recipes/${id}`);
    await expect(page.getByText(`بقلم: نورة ${tag}`)).toBeVisible();
    await expect(page.getByText("اسم مستعار")).toHaveCount(0);
    // الإذن («أسمح بنشرها في كتاب…») للكتاب المطبوع وحده؛ الطباعة والمشاركة والـ PDF لكل طبخة منشورة
    // (قرار المالك 2026-12-19).
    await expect(page.getByRole("button", { name: "🖨️ طباعة" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "📄 حفظ PDF" }),
    ).toBeVisible();
    await expect(page.locator(".share-prominent > summary")).toBeVisible();
    // الإضافة تحتاج حسابًا. حد الإغراق (90 تعديلًا في الدقيقة لكل عنوان) قد يسبق عند تتابع الملفات، فيُنتظر.
    const post = () =>
      request.post("/api/recipes", {
        data: { title: "x" },
        headers: { origin: new URL(page.url()).origin },
      });
    let res = await post();
    if (res.status() === 429) {
      await page.waitForTimeout(
        (Number(res.headers()["retry-after"]) || 30) * 1000 + 500,
      );
      res = await post();
    }
    expect(res.status()).toBe(401);
  });
});
