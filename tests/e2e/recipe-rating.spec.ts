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
    await pool.query("DELETE FROM jdatna.notifications WHERE user_id=ANY($1)", [
      [author, member],
    ]);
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
    // الضغطة قبل جاهزية الصفحة بعد إعادة التحميل قد تضيع، وأول طلب للمسار يُبنى في خادم التطوير فيتأخر:
    // تُعاد الضغطة حتى يظهر التقييم (تقييم 4 نفسه مرتين لا يغيّر شيئًا).
    await expect(async () => {
      await rating.getByRole("radio", { name: "4 من 5" }).click();
      await expect(rating).toContainText("تقييمك: 4 من 5", { timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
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
    await expect(
      page.getByRole("definition").filter({ hasText: "♥" }),
    ).toHaveText("♥ 1");
    await expect(page.locator(".save-toast")).toContainText("تم تسجيل إعجابك");
    await page.reload();
    await page.getByRole("button", { name: "♥ ألغِ إعجابك" }).click();
    await expect(
      page.getByRole("button", { name: "♡ سجّل إعجابك" }),
    ).toBeVisible();
    await expect(
      page.getByRole("definition").filter({ hasText: "♥" }),
    ).toHaveText("♥ 0");
    // صاحب الطبخة يصله إشعار بالإعجاب (طلب المالك 2026-12-20).
    await expect
      .poll(async () =>
        (
          await pool.query(
            "SELECT body FROM jdatna.notifications WHERE user_id=$1 AND url=$2",
            [author, `/recipes/${recipe}`],
          )
        ).rows.map((r) => r.body),
      )
      .toEqual(["أعجب سارة بطبختك «مرقوق التقييم»"]);
    // المشاهدات: فتح العضو للصفحة يُحسب (فتحها الزائر والعضو أكثر من مرة في هذا الاختبار).
    await expect
      .poll(async () =>
        Number(
          (
            await page
              .getByRole("definition")
              .filter({ hasText: "👁" })
              .textContent()
          )?.replace(/\D/g, ""),
        ),
      )
      .toBeGreaterThan(0);
    // «حفظ PDF»: ملف PDF حقيقي بمحتوى، ثم «حفظ على الجهاز» أو «إرسال»، والعدّاد يزيد.
    await page.getByRole("button", { name: "📄 حفظ PDF" }).click();
    const actions = page.getByRole("group", { name: "📄 حفظ PDF" });
    await expect(actions).toBeVisible({ timeout: 30_000 });
    await expect(
      actions.getByRole("button", { name: "📤 إرسال واتساب" }),
    ).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      actions.getByRole("button", { name: "⬇️ حفظ" }).click(),
    ]);
    // (أداة الاختبار تعرض الاسم العربي لرابط blob باسم «download»؛ المتصفح يحفظه باسم الطبخة.)
    expect(download.suggestedFilename()).toMatch(/\.pdf$|^download$/);
    const bytes = (await import("node:fs")).readFileSync(
      (await download.path())!,
    );
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    // صورة الصفحة المنسقة داخل الملف: ليس فارغًا.
    expect(bytes.length).toBeGreaterThan(30_000);
    // اللوحة تبقى ظاهرة بعد الحفظ وبضغط الزر مرة ثانية، وتُغلق بـ«إغلاق» وحده.
    await page.getByRole("button", { name: "📄 حفظ PDF" }).click();
    await expect(actions).toBeVisible();
    await actions.getByRole("button", { name: "إغلاق" }).click();
    await expect(actions).toHaveCount(0);
    const stats = page.getByRole("definition");
    await expect(stats.filter({ hasText: "📄" })).toHaveText("📄 1");
    // المشاركة تُحسب عند اختيار طريقة (نسخ الرابط هنا).
    await page
      .context()
      .grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.locator(".share-prominent > summary").click();
    await page
      .getByRole("button", { name: /نسخ الرابط/ })
      .first()
      .click();
    await expect(stats.filter({ hasText: "↗" })).toHaveText("↗ 1");
    expect(
      (
        await pool.query(
          "SELECT pdf_downloads,shares FROM jdatna.recipe_counters WHERE recipe_id=$1",
          [recipe],
        )
      ).rows,
    ).toEqual([{ pdf_downloads: 1, shares: 1 }]);
    // المكتبة قائمة بلا صور (2026-12-20): الطبخة والاسم والتصنيف فقط.
    await page.goto("/recipes");
    const row = page.getByRole("link", { name: /مرقوق التقييم/ });
    await expect(row).toContainText("بقلم: أم سالم");
    await expect(row.locator(".recipe-row-category")).toHaveText("بلا تصنيف");
    await expect(row.getByRole("img")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  // من أعجب بالطبخة (طلب المالك 2026-12-22): الكاتب يرى الأسماء، والعضو لا يرى القائمة.
  test("the author sees who liked the recipe; a member does not", async ({
    page,
    context,
    baseURL,
  }) => {
    await pool.query("DELETE FROM jdatna.recipe_likes WHERE recipe_id=$1", [
      recipe,
    ]);
    await pool.query(
      "INSERT INTO jdatna.recipe_likes(recipe_id,user_id) VALUES($1,$2)",
      [recipe, member],
    );
    await signIn(context, baseURL, memberToken);
    await page.goto(`/recipes/${recipe}`);
    await expect(page.getByText("📄 حفظ PDF")).toBeVisible();
    await expect(page.getByText(/المعجبون بالطبخة/)).toHaveCount(0);
    await context.clearCookies();
    await signIn(context, baseURL, authorToken);
    await page.goto(`/recipes/${recipe}`);
    const likers = page.locator(".recipe-likers");
    await expect(likers.locator("summary")).toHaveText("المعجبون بالطبخة (1)");
    await likers.locator("summary").click();
    await expect(likers.getByRole("listitem")).toHaveCount(1);
    await expect(likers.getByRole("listitem")).toContainText("♥ سارة");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    await page
      .locator(".recipe-top-actions")
      .screenshot({
        path: `/tmp/claude-0/s/075405664800/scratchpad/likers-${test.info().project.name}.png`,
      })
      .catch(() => {});
    await pool.query("DELETE FROM jdatna.recipe_likes WHERE recipe_id=$1", [
      recipe,
    ]);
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
    // زيارة الكاتب لصفحة طبخته لا تُحسب مشاهدة.
    const before =
      (
        await pool.query(
          "SELECT views FROM jdatna.recipe_counters WHERE recipe_id=$1",
          [recipe],
        )
      ).rows[0]?.views ?? 0;
    await page.reload();
    await page.waitForTimeout(1500);
    expect(
      (
        await pool.query(
          "SELECT views FROM jdatna.recipe_counters WHERE recipe_id=$1",
          [recipe],
        )
      ).rows[0]?.views ?? 0,
    ).toBe(before);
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
