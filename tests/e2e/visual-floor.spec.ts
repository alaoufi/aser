import { expect, test } from "@playwright/test";

/**
 * 9.18.2.7 (ملاحظات الفحص البصري، اختيار المالك B): لا نص ظاهر أصغر من 12px، ولا رابط أو زر
 * أقصر من 24px على الجوال والتابلت. أرقام الشارات الدائرية مستثناة، لأنها داخل دائرة ثابتة.
 * والرابط داخل جملة مستثنى أيضًا (استثناء «inline» في WCAG 2.5.8)، مثل «تعرّف على خبز».
 * والتابلت يُفحص بعرضه داخل مشروع الجوال.
 */
const pages = ["/", "/guide"];
const exempt = ".bottom-nav-badge, .notif-count, .logo-count, .sr-only";

for (const path of pages) {
  test(`text ≥ 12px and touch targets ≥ 24px on ${path}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "Touch devices only");
    for (const width of [390, 820]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const found = await page.evaluate((exempt) => {
        const small: string[] = [];
        const tiny: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("body *")) {
          if (el.closest(exempt) || el.closest("nextjs-portal")) continue;
          const cs = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          if (cs.visibility === "hidden" || box.width === 0) continue;
          const text = [...el.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent?.trim(),
          );
          if (text && parseFloat(cs.fontSize) < 12)
            small.push(`${el.textContent?.trim().slice(0, 30)} ${cs.fontSize}`);
          if (
            el.matches("a[href], button, [role=button], [role=tab]") &&
            !(cs.display === "inline" && el.closest("p")) &&
            (box.width < 24 || box.height < 24)
          )
            tiny.push(
              `${el.textContent?.trim().slice(0, 30)} ${Math.round(box.width)}x${Math.round(box.height)}`,
            );
        }
        return { small, tiny };
      }, exempt);
      expect(found.small, `small text at ${width}px`).toEqual([]);
      expect(found.tiny, `small targets at ${width}px`).toEqual([]);
    }
  });
}
