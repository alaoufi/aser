import { expect, test, type BrowserContext } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { answerConfirm } from "./confirm";

/**
 * «طباعة كتاب» من مكتبة الطبخات (طلب المالك 2026-12-19، قاعدة اختبار معزولة): الإدارة تنشئ كتابًا بنصوص مقترحة،
 * وتضيف طبخة منشورة لفصل وتعدّلها بتصرف، وتكتب الردمك، وتحفظ؛ والمعاينة كتاب كامل من الغلاف إلى الخاتمة،
 * والطبخة في الموقع لا تتغير.
 */
test.describe("recipe book", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const editor = randomUUID(),
    author = randomUUID(),
    recipe = randomUUID(),
    noBook = randomUUID();
  const site = randomBytes(32).toString("hex"),
    panel = randomBytes(32).toString("hex");
  const tag = randomUUID().slice(0, 5);
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      `INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at,permissions) VALUES
        ($1,'محرر الكتاب',$2,'customer',now(),ARRAY['recipes']),($3,'الكاتبة',$4,'customer',now(),'{}')`,
      [editor, phone(), author, phone()],
    );
    await pool.query(
      `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,allow_share,status,reviewed_at)
       VALUES($1,$2,$3,'كوب طحين\nلحم غنم','يُطبخ اللحم ثم يضاف العجين.','أم سالم',true,'approved',now()),
             ($4,$2,$5,'رز ولحم','يطبخ على نار هادئة','أم سالم',false,'approved',now())`,
      [recipe, author, `مرقوق الكتاب ${tag}`, noBook, `كبسة بلا إذن ${tag}`],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '1 hour')",
      [sha(site), editor],
    );
    await pool.query(
      "INSERT INTO jdatna.sessions(token_hash,user_id,expires_at,scope) VALUES($1,$2,now()+interval '1 hour','admin')",
      [sha(panel), editor],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.recipe_books WHERE created_by=$1", [
      editor,
    ]);
    await pool.query("DELETE FROM jdatna.recipes WHERE id=ANY($1)", [
      [recipe, noBook],
    ]);
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=$1", [editor]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [editor, author],
    ]);
    await pool.end();
  });
  const login = (context: BrowserContext, baseURL: string | undefined) => {
    const domain = new URL(baseURL ?? "http://127.0.0.1:3000").hostname;
    return context.addCookies(
      Object.entries({ jdatna_session: site, jdatna_admin: panel }).map(
        ([name, value]) => ({ name, value, domain, path: "/" }),
      ),
    );
  };

  test("the admin builds a book from published recipes and previews it from cover to closing", async ({
    page,
    context,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    await login(context, baseURL);
    await page.goto("/admin/recipes");
    await page.getByRole("link", { name: "📖 طباعة كتاب" }).click();
    await expect(page).toHaveURL(/\/admin\/recipes\/book$/);
    await page.getByRole("button", { name: "📖 كتاب جديد" }).click();
    await expect(page).toHaveURL(/\/admin\/recipes\/book\/[0-9a-f-]{36}$/, {
      timeout: 20_000,
    });
    // النصوص جاهزة، والردمك والإيداع والكاتب فارغة.
    await expect(page.getByLabel("عنوان الكتاب")).toHaveValue("من مطبخ جدتنا");
    await expect(page.getByLabel("المقدمة")).not.toHaveValue("");
    await expect(page.getByLabel(/^ردمك/)).toHaveValue("");
    await expect(page.getByLabel(/^رقم الإيداع/)).toHaveValue("");
    await expect(page.getByLabel(/^إعداد/)).toHaveValue("");
    // نماذج الغلاف الخمسة، والافتراضي «سدو بني».
    const covers = page.getByRole("radiogroup", { name: "تصميم الغلاف" });
    await expect(covers.getByRole("radio")).toHaveCount(5);
    await expect(covers.getByRole("radio", { name: "سدو بني" })).toBeChecked();
    await covers.getByText("نجدي بنقش").click();
    await expect(
      covers.getByRole("radio", { name: "نجدي بنقش" }),
    ).toBeChecked();
    await page.getByLabel(/^ردمك/).fill("978-603-12-3456-7");
    await page.getByLabel(/^إعداد/).fill(`فريق أكلات جدتنا ${tag}`);
    // الطبخة المنشورة في الفصل الأول، ثم تعديلها بتصرف.
    const first = page.getByRole("group", { name: "الفصل 1" });
    // لا تُعرض للكتاب إلا الطبخات التي أذن كاتبها بنشرها فيه.
    await expect(
      first.getByLabel("أضف طبخة منشورة لهذا الفصل").locator("option", {
        hasText: `كبسة بلا إذن ${tag}`,
      }),
    ).toHaveCount(0);
    await first
      .getByLabel("أضف طبخة منشورة لهذا الفصل")
      .selectOption({ label: `مرقوق الكتاب ${tag} — أم سالم` });
    await first.getByRole("button", { name: "تعديل بتصرف" }).click();
    await first
      .getByLabel("الطريقة")
      .fill("يُطبخ اللحم على نار هادئة ثم يضاف العجين رقيقًا.");
    await page.getByRole("button", { name: "حفظ الكتاب" }).first().click();
    await expect(page.locator(".save-toast")).toContainText("حُفظ الكتاب", {
      timeout: 20_000,
    });
    await expect(
      page.getByRole("button", { name: "محفوظ ✓" }).first(),
    ).toBeVisible();
    // الطبخة في الموقع كما هي.
    expect(
      (
        await pool.query("SELECT method FROM jdatna.recipes WHERE id=$1", [
          recipe,
        ])
      ).rows[0].method,
    ).toBe("يُطبخ اللحم ثم يضاف العجين.");

    // المعاينة: الغلاف، والبيانات، والمقدمة، والفهرس، والفصل والطبخة المعدّلة، والخاتمة.
    await page.getByRole("link", { name: "🖨️ معاينة وطباعة" }).click();
    const book = page.getByRole("article", { name: "من مطبخ جدتنا" });
    await expect(book.getByRole("heading", { level: 1 })).toHaveText(
      "من مطبخ جدتنا",
    );
    // الغلاف بالنموذج المختار، والكتاب بخط النسخ (أميري).
    expect(
      await book
        .locator("section")
        .first()
        .evaluate((el) => el.className),
    ).toContain("cover_najdi");
    expect(
      await book.evaluate((el) => getComputedStyle(el).fontFamily),
    ).toContain("Amiri");
    const info = book.getByRole("region", { name: "بيانات الكتاب" });
    await expect(info).toContainText("978-603-12-3456-7");
    await expect(info).toContainText("أكلات جدتنا");
    await expect(info).not.toContainText("رقم الإيداع");
    await expect(book.getByRole("heading", { name: "المقدمة" })).toBeVisible();
    await expect(book.getByRole("heading", { name: "الفهرس" })).toBeVisible();
    await expect(book.getByText("الفصل 1: الأطباق الرئيسية")).toBeVisible();
    // الفصول الفارغة لا تُطبع.
    await expect(book.getByText("الحلويات")).toHaveCount(0);
    const page1 = book.getByRole("region", { name: `مرقوق الكتاب ${tag}` });
    await expect(page1).toContainText("على نار هادئة");
    await expect(page1).toContainText("بقلم: أم سالم");
    await expect(book.getByRole("heading", { name: "الخاتمة" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "🖨️ طباعة أو حفظ PDF" }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/recipe-book-${test.info().project.name}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);

    // حذف المسودة بتأكيد.
    await page.goto("/admin/recipes/book");
    const row = page.getByRole("listitem").filter({ hasText: "من مطبخ جدتنا" });
    await row.first().getByRole("button", { name: "حذف" }).click();
    await answerConfirm(page, { text: "حذف مسودة كتاب" });
    await expect(page.locator(".save-toast")).toContainText(
      "حُذفت مسودة الكتاب",
    );
  });
});
