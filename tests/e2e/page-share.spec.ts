import { test, expect } from "@playwright/test";

/**
 * زر «مشاركة» في كل صفحة عامة لها عمل (طلب المالك 2026-12-18)، ومنها «مكتبة أكلات جدتنا»: يفتح قائمة
 * فيها واتساب وتيليجرام وفيسبوك وتويتر وسناب برابط الصفحة نفسها، ونسخ الرابط.
 */
const pages = [
  "/recipes",
  "/akalat",
  "/akalat/%D8%AC%D8%B1%D9%8A%D8%B4",
  "/offers",
  "/subscriptions",
  "/producers",
  "/browse",
  "/search?q=%D8%AC%D8%B1%D9%8A%D8%B4",
  "/table",
  "/guide",
  "/about",
];

for (const path of pages)
  test(`${decodeURI(path)} has a share button for every app and copying the link`, async ({
    page,
  }) => {
    // المكتبة والاشتراكات تقرآن من قاعدة البيانات؛ مهمة CI لاختبارات المتصفح تعمل بلا قاعدة.
    test.skip(
      !process.env.DATABASE_URL &&
        ["/recipes", "/subscriptions"].includes(path),
      "تحتاج قاعدة بيانات",
    );
    await page.goto(path);
    const share = page.locator(".page-share .share-menu");
    await expect(share).toHaveCount(1);
    await share.locator("summary").click();
    const list = share.getByRole("list");
    const whatsapp = list.getByRole("link", { name: /واتساب/ });
    await expect(whatsapp).toBeVisible();
    // الرابط المرسل رابط الصفحة نفسها على العنوان الأساسي.
    await whatsapp.evaluate((a) =>
      a.addEventListener("click", (e) => e.preventDefault()),
    );
    await whatsapp.click();
    // الرابط مرمّز داخل رابط واتساب، وحروفه العربية مرمّزة فيه أيضًا. يُقرأ من العنصر مباشرة لأن القائمة
    // أُغلقت بعد الاختيار.
    const href = decodeURIComponent(
      decodeURIComponent(
        await share
          .locator('a[href*="wa.me"], a[href*="whatsapp"]')
          .first()
          .evaluate((a) => (a as HTMLAnchorElement).href),
      ),
    );
    const pathname = decodeURIComponent(path.split("?")[0]);
    expect(href).toContain(`https://jdtna.sa${pathname}`);
    // اختيار تطبيق يُغلق القائمة (طلب المالك 2026-12-20)، فتُفتح من جديد لبقية التطبيقات.
    await expect(whatsapp).toBeHidden();
    await share.locator("summary").click();
    for (const app of [/تيليجرام/, /فيسبوك/, /تويتر|إكس/, /سناب/])
      await expect(list.getByRole("link", { name: app })).toBeVisible();
    await expect(
      list.getByRole("button", { name: "نسخ الرابط", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  });
