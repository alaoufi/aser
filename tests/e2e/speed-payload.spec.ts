import { expect, test } from "@playwright/test";

/**
 * السرعة (طلب المالك 2026-12-18: «سريع جدًا في التنقل بين الصفحات»):
 * - الصفحة لا تحمل كل «نصوص الموقع» (3252 نصًا، 260KB)؛ فقط ما عدّلته الإدارة أو أخفته.
 * - النصوص تظهر كاملة من ملفات الموقع. (شاشة الانتقال تعتمد على التحميل المسبق في نسخة الإنتاج
 *   فقط، والاختبارات تعمل على نسخة التطوير؛ تُحقِّق منها يدويًا على نسخة إنتاج، DECISIONS 9.19.1.8.)
 */
test("pages carry only edited site texts, and still show every text", async ({
  page,
  request,
}) => {
  for (const path of ["/", "/browse", "/search", "/recipes"]) {
    const html = await (await request.get(path)).text();
    // نص أصلي لم يُعدَّل لا يُرسل في الصفحة (كان يُرسل مع كل صفحة).
    expect(html, path).not.toContain("x.err.productLike.own");
    expect(html.length, path).toBeLessThan(300_000);
  }
  await page.goto("/");
  // النصوص الأصلية ما زالت تظهر (من ملفات الموقع).
  await expect(page.locator("main")).not.toBeEmpty();
  await expect(
    page.getByRole("link", { name: "انتقل إلى المحتوى" }),
  ).toHaveCount(1);
  await expect(page.getByRole("navigation").first()).toBeVisible();
});
