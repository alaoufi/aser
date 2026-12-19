import { expect, test } from "@playwright/test";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { clickAndConfirm } from "./confirm";

/**
 * صفحة الطبخة (طلب المالك 2026-12-19، قاعدة اختبار معزولة): زر «شارك الطبخة» واضح أعلى الصفحة تحت اسم الكاتب،
 * و«قيّم الطبخة» بنجوم من 1 إلى 5 للعضو، ورابط الدخول للزائر، وملاحظة للكاتب بدل النجوم.
 */
test.describe("recipe page share and rating", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database environment",
  );
  let pool: Pool;
  const author = randomUUID(),
    member = randomUUID(),
    recipe = randomUUID();
  const authorToken = randomBytes(32).toString("hex"),
    memberToken = randomBytes(32).toString("hex");
  const sha = (v: string) => createHash("sha256").update(v).digest("hex");
  const phone = () =>
    "+9665" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS n")).rows[0].n,
    ).toMatch(/^jdatna_test_/);
    await pool.query(
      "INSERT INTO jdatna.users(id,name,phone,role,phone_verified_at) VALUES($1,'الكاتبة',$2,'customer',now()),($3,'سارة',$4,'customer',now())",
      [author, phone(), member, phone()],
    );
    await pool.query(
      `INSERT INTO jdatna.recipes(id,user_id,title,ingredients,method,author_name,allow_share,status,reviewed_at)
       VALUES($1,$2,'مرقوق التقييم','كوب طحين\nكوسا وجزر\nلحم غنم','يُطبخ اللحم مع الخضار ثم يضاف العجين.','أم سالم',true,'approved',now())`,
      [recipe, author],
    );
    await pool.query(
      `INSERT INTO jdatna.sessions(token_hash,user_id,expires_at) VALUES
        ($1,$2,now()+interval '1 hour'),($3,$4,now()+interval '1 hour')`,
      [sha(authorToken), author, sha(memberToken), member],
    );
  });
  test.afterAll(async () => {
    await pool.query("DELETE FROM jdatna.recipes WHERE id=$1", [recipe]);
    await pool.query("DELETE FROM jdatna.sessions WHERE user_id=ANY($1)", [
      [author, member],
    ]);
    await pool.query("DELETE FROM jdatna.users WHERE id=ANY($1)", [
      [author, member],
    ]);
    await pool.end();
  });
  const signIn = async (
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

  test("the share button is clear at the top, and a member rates the recipe", async ({
    page,
    context,
    baseURL,
  }) => {
    // الزائر: زر المشاركة ظاهر أول الصفحة دون تمرير، ورابط الدخول للتقييم.
    await page.goto(`/recipes/${recipe}`);
    const share = page.locator(".share-prominent > summary");
    await expect(share).toHaveText(/شارك الطبخة/);
    await expect(share).toBeInViewport();
    const rating = page.getByRole("region", { name: "قيّم الطبخة" });
    // المشاركة والتقييم بالأعلى تحت اسم الكاتب، قبل المكونات (طلب المالك 2026-12-19).
    await expect(rating.getByRole("heading")).toBeInViewport();
    const top = async (name: string) =>
      (await page.getByRole("heading", { name }).boundingBox())!.y;
    expect(await top("قيّم الطبخة")).toBeLessThan(
      await top("المكونات والمقادير"),
    );
    await expect(rating).toContainText("لا توجد تقييمات بعد");
    await expect(
      rating.getByRole("link", { name: "سجّل الدخول لتقيّم الطبخة" }),
    ).toBeVisible();

    // العضو يقيّم بأربع نجوم ثم يغيّر إلى خمس، ويبقى تقييمه بعد إعادة الفتح.
    await signIn(context, baseURL, memberToken);
    await page.reload();
    await expect(rating).toContainText("جرّبتها؟ اضغط النجوم لتقيّمها.");
    await rating.getByRole("radio", { name: "4 من 5" }).click();
    // أول طلب للمسار يُبنى في خادم التطوير فيتأخر: مهلة أطول.
    await expect(rating).toContainText("تقييمك: 4 من 5", { timeout: 20_000 });
    await expect(page.locator(".save-toast")).toContainText(
      "شكرًا، وصل تقييمك",
    );
    await expect(rating.getByRole("img")).toHaveAttribute("aria-label", /4/);
    await rating.getByRole("radio", { name: "5 من 5" }).click();
    await expect(rating).toContainText("تقييمك: 5 من 5");
    await page.reload();
    await expect(rating).toContainText("تقييمك: 5 من 5");
    await expect(rating.getByRole("radio", { name: "5 من 5" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(
      (
        await pool.query(
          "SELECT stars FROM jdatna.recipe_ratings WHERE recipe_id=$1 AND user_id=$2",
          [recipe, member],
        )
      ).rows,
    ).toEqual([{ stars: 5 }]);
    // الإعجاب بجانب المشاركة: «♡ سجّل إعجابك» ← «♥ ألغِ إعجابك» ورسالة بمعناها.
    await page.getByRole("button", { name: "♡ سجّل إعجابك" }).click();
    await expect(
      page.getByRole("button", { name: "♥ ألغِ إعجابك" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("1 إعجاب")).toBeVisible();
    await expect(page.locator(".save-toast")).toContainText("تم تسجيل إعجابك");
    await page.reload();
    await page.getByRole("button", { name: "♥ ألغِ إعجابك" }).click();
    await expect(
      page.getByRole("button", { name: "♡ سجّل إعجابك" }),
    ).toBeVisible();
    await expect(page.getByText("0 إعجاب")).toBeVisible();
    // بطاقة الطبخة في المكتبة تحمل التقييم.
    await page.goto("/recipes");
    await expect(
      page.getByRole("link", { name: /مرقوق التقييم/ }).getByRole("img"),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  test("the author sees a note instead of stars", async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, baseURL, authorToken);
    await page.goto(`/recipes/${recipe}`);
    const rating = page.getByRole("region", { name: "قيّم الطبخة" });
    await expect(rating).toContainText("التقييم لبقية الأعضاء؛ هذه طبختك.");
    await expect(rating.getByRole("radio")).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "♡ سجّل إعجابك" }),
    ).toHaveCount(0);
    // «حفظ PDF» بجانب المشاركة بالأعلى (طلب المالك 2026-12-19).
    await expect(
      page.getByRole("button", { name: "📄 حفظ PDF" }),
    ).toBeVisible();
    // الحذف بتأكيد داخل الصفحة لا نافذة المتصفح، و«تراجع» لا يحذف.
    let browserDialog = false;
    page.on("dialog", (d) => {
      browserDialog = true;
      void d.dismiss();
    });
    const del = page.getByRole("button", { name: "حذف الطبخة" });
    await clickAndConfirm(page, del, { yes: false, text: "مرقوق التقييم" });
    expect(
      (await pool.query("SELECT 1 FROM jdatna.recipes WHERE id=$1", [recipe]))
        .rowCount,
    ).toBe(1);
    await clickAndConfirm(page, del);
    await expect(page.locator(".save-toast")).toContainText("حُذفت الطبخة", {
      timeout: 20_000,
    });
    await expect
      .poll(
        async () =>
          (
            await pool.query("SELECT 1 FROM jdatna.recipes WHERE id=$1", [
              recipe,
            ])
          ).rowCount,
      )
      .toBe(0);
    expect(browserDialog).toBe(false);
  });
});
