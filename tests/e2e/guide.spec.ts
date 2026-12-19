import { test, expect } from "@playwright/test";

test("the user guide is a book: contents first, pages turn, and chapters open from the index", async ({
  page,
}) => {
  await page.goto("/guide");
  await expect(
    page.getByRole("heading", { level: 1, name: "دليل المستخدم" }),
  ).toBeVisible();
  const book = page.getByRole("region", { name: "دليل المستخدم" });
  await expect(book.getByText("الغلاف")).toBeVisible();
  await expect(book.getByRole("button", { name: "→ السابقة" })).toBeDisabled();
  await book.getByRole("button", { name: "افتح الكتاب ←" }).click();
  // الفهرس أول صفحة، وفيه كل الفصول.
  const toc = book.getByRole("list", { name: "الفهرس" });
  await expect(toc).toBeVisible();
  await expect(toc.getByRole("link")).toHaveCount(17);
  await toc.getByRole("link", { name: /الرسائل الصوتية/ }).click();
  await expect(page).toHaveURL(/#voice$/);
  const voice = book.getByRole("article", { name: "الرسائل الصوتية" });
  await expect(voice).toBeVisible();
  await expect(voice).toContainText("حتى دقيقتين");
  // الصفحات المطوية خاملة: لا تصلها لوحة المفاتيح ولا قارئ الشاشة.
  await expect(book.getByRole("article", { name: "التقييم" })).toHaveCount(0);
  await book.getByRole("button", { name: "التالية ←" }).click();
  await expect(book.getByRole("article", { name: "التقييم" })).toHaveCount(0);
  await expect(
    page.getByRole("article", { name: /الاشتراكات|الإبلاغ والحظر/ }).first(),
  ).toBeVisible();
  // الأسهم: الأيمن للسابقة في الكتاب العربي.
  await page.keyboard.press("ArrowRight");
  await expect(voice).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("a chapter link opens the book on that chapter, and the full text mode lists every chapter", async ({
  page,
}) => {
  await page.goto("/guide#safety");
  const book = page.getByRole("region", { name: "دليل المستخدم" });
  await expect(
    book.getByRole("article", { name: "الإبلاغ والحظر" }),
  ).toContainText("نعم، احظر المحادثة");
  await page.getByRole("button", { name: "عرض الدليل نصًّا متصلًا" }).click();
  await expect(page.getByRole("article")).toHaveCount(17);
  await expect(
    page.getByRole("button", { name: "طباعة الدليل" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "عرض الكتاب ثلاثي الأبعاد" }).click();
  await expect(
    page.getByRole("region", { name: "دليل المستخدم" }),
  ).toBeVisible();
});

test("the guide is linked from the site footer", async ({ page }) => {
  await page.goto("/about");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "دليل المستخدم" })
    .click();
  await expect(page).toHaveURL(/\/guide$/);
});

test("the family-table chapter tells families where to pick their table", async ({
  page,
}) => {
  await page.goto("/guide#family-table");
  const chapter = page.getByRole("article", { name: "مائدة الأسرة" });
  await expect(chapter).toBeVisible();
  await expect(chapter).toContainText("اختر مائدة أسرتك");
  await expect(chapter).toContainText("حياكم الله");
  await expect(
    chapter.getByRole("link", { name: /اختر مائدة أسرتك/ }),
  ).toHaveAttribute("href", "/dashboard/identity#table");
});

// ملاحظة المالك 2026-12-19: السحب لأعلى وأسفل يرفع الصفحة الطويلة، واليمين واليسار يقلبها.
test("swiping up and down scrolls the guide page; only a sideways swipe turns it", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "السحب باللمس على الجوال");
  await page.goto("/guide#voice");
  const book = page.getByRole("region", { name: "دليل المستخدم" });
  const voice = book.getByRole("article", { name: "الرسائل الصوتية" });
  await expect(voice).toBeVisible();
  const swipe = (from: [number, number], to: [number, number]) =>
    book.evaluate(
      (el, [a, b]) => {
        const t = (x: number, y: number) =>
          new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
        el.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            touches: [t(a[0], a[1])],
            changedTouches: [t(a[0], a[1])],
          }),
        );
        el.dispatchEvent(
          new TouchEvent("touchend", {
            bubbles: true,
            touches: [],
            changedTouches: [t(b[0], b[1])],
          }),
        );
      },
      [from, to] as const,
    );
  // سحب لأعلى مع ميل جانبي طبيعي (70 بكسل): لا تُقلب الصفحة.
  await swipe([200, 600], [130, 250]);
  await page.waitForTimeout(400);
  await expect(voice).toBeVisible();
  await swipe([150, 250], [215, 600]);
  await page.waitForTimeout(400);
  await expect(voice).toBeVisible();
  // سحب أفقي واضح من اليمين إلى اليسار: الصفحة السابقة.
  await swipe([300, 400], [80, 420]);
  await expect(voice).toBeHidden();
});
