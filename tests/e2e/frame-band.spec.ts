import { expect, test } from "@playwright/test";

/**
 * البرواز المزخرف (شريط النقاط والمثلثات) يُرسم فوق حافة بطاقة المنتج بسماكة --fw. بلاغ المالك
 * 2026-11-30: أول حرف من الكلمات كان مختفيًا تحته. الكتابة والشارة يجب أن تبدأ بعد الشريط.
 */
test("text and badge start after the decorated frame band", async ({
  page,
}) => {
  await page.goto("/browse");
  const card = page.locator(".product-card").first();
  test.skip((await card.count()) === 0, "لا بطاقات بلا قاعدة الاختبار");
  const gaps = await card.evaluate((el) => {
    el.classList.forEach((c) => {
      if (c.startsWith("frame-")) el.classList.remove(c);
    });
    el.classList.add("frame-band");
    (el as HTMLElement).style.setProperty("--fw", "12px");
    const edge = el.getBoundingClientRect();
    const start = (sel: string) => {
      const t = el.querySelector(sel);
      if (!t) return 99;
      const r = document.createRange();
      r.selectNodeContents(t);
      // العربية من اليمين: بداية الكلمة عند الحافة اليمنى.
      return edge.right - r.getBoundingClientRect().right;
    };
    return { title: start(".card-body h3"), badge: start(".badge") };
  });
  expect(gaps.title).toBeGreaterThanOrEqual(12);
  expect(gaps.badge).toBeGreaterThanOrEqual(12);
});
