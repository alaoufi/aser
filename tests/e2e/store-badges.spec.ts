import { test, expect } from "@playwright/test";
import { Pool } from "pg";

// أزرار المتجرين أسفل الموقع: App Store دائمًا، وGoogle Play بالتفعيل أو عند نشر التطبيق، ولا شيء داخل التطبيقين.
test.describe("store download buttons in the footer", () => {
  test.skip(
    process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
    "Requires isolated database",
  );
  test.describe.configure({ mode: "serial" });
  let pool: Pool | undefined,
    previous: string | undefined,
    started = false;
  const save = (value: unknown) =>
    pool!.query(
      `INSERT INTO jdatna.site_settings(key,value,updated_at) VALUES('app:links',$1,now())
       ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,
      [JSON.stringify(value)],
    );
  test.beforeAll(async () => {
    pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
    expect(
      (await pool.query("SELECT current_database() AS name")).rows[0].name,
    ).toMatch(/^jdatna_test_/);
    started = true;
    previous = (
      await pool.query(
        "SELECT value FROM jdatna.site_settings WHERE key='app:links'",
      )
    ).rows[0]?.value;
  });
  test.afterAll(async () => {
    if (started) {
      if (previous === undefined)
        await pool!.query(
          "DELETE FROM jdatna.site_settings WHERE key='app:links'",
        );
      else
        await pool!.query(
          "UPDATE jdatna.site_settings SET value=$1 WHERE key='app:links'",
          [previous],
        );
    }
    await pool?.end();
  });

  test("App Store always shows, Google Play once enabled, and none inside the apps", async ({
    browser,
  }) => {
    const base = {
      androidPackage: "",
      androidFingerprints: [],
      iosAppIds: [],
    };
    // تطبيق الآيفون منشور: زره ظاهر دائمًا، حتى لو لم يُفعَّل. وزر Google Play مخفي قبل تفعيله
    // (صفحة التطبيق في المتجر غير منشورة بعد، فلا يظهر تلقائيًا).
    await save({ ...base, showAppStore: false, showPlayStore: false });
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/");
    const badges = page.getByTestId("store-badges");
    await expect(
      badges.getByRole("link", { name: "حمّل من App Store" }),
    ).toHaveAttribute("href", "https://apps.apple.com/sa/app/id6833382132");
    await expect(
      badges.getByRole("link", { name: "احصل عليه من Google Play" }),
    ).toHaveCount(0);
    // الأزرار في عمود اسم الموقع، تحت الاسم مباشرة.
    await expect(
      page.locator(".footer-brand-col").getByTestId("store-badges"),
    ).toBeVisible();

    await save({ ...base, showAppStore: true, showPlayStore: true });
    await page.goto("/");
    await expect(
      badges.getByRole("link", { name: "حمّل من App Store" }),
    ).toHaveAttribute("href", "https://apps.apple.com/sa/app/id6833382132");
    await expect(
      badges.getByRole("link", { name: "احصل عليه من Google Play" }),
    ).toHaveAttribute(
      "href",
      "https://play.google.com/store/apps/details?id=com.jdatna.app",
    );

    // داخل تطبيق الآيفون (?source=ios) وأندرويد (?source=app): لا أزرار، وتبقى مخفية بالتنقل.
    for (const source of ["ios", "app"]) {
      const app = await context.newPage();
      await app.goto(`/?source=${source}`);
      await expect(app.getByTestId("store-badges-in-app")).toHaveCount(1);
      await app.goto("/about");
      await expect(app.locator("footer")).toBeVisible();
      await expect(app.getByTestId("store-badges-in-app")).toHaveCount(1);
      await expect(app.getByTestId("store-badges")).toHaveCount(0);
      await app.close();
    }

    // تطبيق أندرويد بلا ?source=app (فُتح من إشعار أو رابط أو جلسة جديدة؛ ملاحظة المالك 2026-12-06):
    // يُعرف بعرض «standalone»، أو بالفتح من تطبيق أندرويد (android-app://). والمتصفح العادي تبقى فيه.
    const standalone = await context.newPage();
    await standalone.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes("display-mode: standalone")
          ? ({ ...real(q), matches: true, media: q } as MediaQueryList)
          : real(q);
    });
    await standalone.goto("/about");
    await expect(standalone.locator("footer")).toBeVisible();
    await expect(standalone.getByTestId("store-badges-in-app")).toHaveCount(1);
    await expect(standalone.getByTestId("store-badges")).toHaveCount(0);
    await standalone.screenshot({
      path: "test-results/store-badges-in-app.png",
      fullPage: true,
    });
    await standalone.close();
    // المتصفح يُسقط مرجع android-app:// من الطلب، فيُحاكى في الصفحة كما يضعه تطبيق أندرويد (للصفحة الأولى فقط).
    const fromApp = await context.newPage();
    await fromApp.addInitScript(() => {
      if (sessionStorage.getItem("test:first")) return;
      sessionStorage.setItem("test:first", "1");
      Object.defineProperty(document, "referrer", {
        get: () => "android-app://com.jdatna.app/",
      });
    });
    await fromApp.goto("/about");
    await expect(fromApp.getByTestId("store-badges-in-app")).toHaveCount(1);
    await fromApp.goto("/about");
    await expect(fromApp.locator("footer")).toBeVisible();
    await expect(fromApp.getByTestId("store-badges-in-app")).toHaveCount(1);
    await expect(fromApp.getByTestId("store-badges")).toHaveCount(0);
    await fromApp.close();
    const browserPage = await context.newPage();
    await browserPage.goto("/about");
    await expect(browserPage.getByTestId("store-badges")).toBeVisible();
    await browserPage.close();
    await context.close();
  });
});
