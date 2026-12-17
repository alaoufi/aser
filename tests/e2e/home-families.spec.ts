import { expect, test } from "@playwright/test";
import { Pool } from "pg";

/**
 * الأسر المنتجة هي الأساس في الرئيسية (طلب المالك 2026-12-13): حتى ١٢ مربعًا، وتحتها قائمة
 * منسدلة «الاسم — المنطقة» تطابق قاعدة الاختبار (2026-12-13).
 */
for (const viewport of [
  { width: 390, height: 844 },
  { width: 1366, height: 900 },
]) {
  test(`family squares and the families list match the database (${viewport.width}px)`, async ({
    page,
  }) => {
    test.skip(
      process.env.JDATNA_TEST_DB !== "true" || !process.env.DATABASE_URL,
      "يحتاج قاعدة الاختبار",
    );
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const families = (
        await pool.query(
          `SELECT p.slug,c.name AS city,r.name AS region,
             ARRAY(SELECT x.name FROM jdatna.products x WHERE x.producer_id=p.id AND x.visible AND x.deleted_at IS NULL) AS products
           FROM jdatna.producer_profiles p JOIN jdatna.cities c ON c.id=p.city_id
           JOIN jdatna.regions r ON r.id=c.region_id
           WHERE p.status='approved' AND NOT p.review_only`,
        )
      ).rows as {
        slug: string;
        city: string;
        region: string;
        products: string[];
      }[];
      await page.setViewportSize(viewport);
      await page.goto("/");
      const cards = page.locator(
        ".home-producers .producer-grid .producer-card",
      );
      const toggle = page.locator(".family-menu-toggle");
      if (!families.length) {
        await expect(toggle).toHaveCount(0);
        return;
      }
      // شارة المنطقة بلا كلمة «منطقة»، والاسم من كلمتين بخط أصغر (طلب المالك 2026-12-18).
      const regions = await cards.locator(".loc-region").evaluateAll((els) =>
        els.map((e) => ({
          text: (e.textContent ?? "").trim(),
          long: e.classList.contains("is-long"),
          cut: e.scrollWidth > e.clientWidth + 1,
        })),
      );
      const known = new Set(
        families.map((f) => f.region.replace(/^(?:ال)?منطقة\s+/, "")),
      );
      for (const r of regions) {
        expect(r.text).not.toMatch(/منطقة/);
        expect(known.has(r.text)).toBe(true);
        expect(r.long).toBe(/\s/.test(r.text));
        expect(r.cut).toBe(false);
      }
      // القائمة المنسدلة مخفية افتراضيًا (طلب المالك 2026-12-18)، وتظهر بمفتاحها في الإدارة.
      const menuOn =
        (
          await pool.query(
            "SELECT value FROM jdatna.site_settings WHERE key='setting.home.familyMenu'",
          )
        ).rows[0]?.value === "on";
      if (!menuOn) {
        await expect(toggle).toHaveCount(0);
        // لا مربع فارغ مكان رابط «كل الأسر المنتجة» إن أُخفي نصه.
        for (const t of await page
          .locator(".family-all-link")
          .allTextContents())
          expect(t.trim()).not.toBe("");
        return;
      }
      await toggle.click();
      const links = page.locator("#home-family-menu button");
      expect(await cards.count()).toBeLessThanOrEqual(12);
      expect(await cards.count()).toBe(Math.min(12, await links.count()));
      // كل أسرة: الاسم ثم المدينة والمنطقة، في سطر واحد، مرتبة بالاسم.
      const listed = await links.evaluateAll((els) =>
        els.map((e) => ({
          slug: e.getAttribute("data-slug") ?? "",
          name: e.querySelector("strong")?.textContent ?? "",
          place: e.querySelector("small")?.textContent ?? "",
          oneLine: (e as HTMLElement).getBoundingClientRect().height < 48,
        })),
      );
      for (const o of listed) {
        const f = families.find((x) => x.slug === o.slug);
        expect(f, `أسرة في القائمة غير معتمدة: ${o.slug}`).toBeTruthy();
        if (f) {
          expect(o.place).toContain(f.city);
          expect(o.place).toContain(f.region.replace(/^منطقة\s+/, ""));
        }
        expect(o.oneLine).toBe(true);
      }
      const names = listed.map((o) => o.name);
      expect(names).toEqual(
        [...names].sort((a, b) => a.localeCompare(b, "ar")),
      );
      // المنتجات مخفية حتى تُختار أسرة، فتظهر منتجاتها تحت القائمة (2026-12-13).
      await expect(page.locator(".family-picked")).toHaveCount(0);
      if (listed[0]) {
        await links.first().click();
        await expect(page).toHaveURL(
          new RegExp(`family=${encodeURIComponent(listed[0].slug)}`),
        );
        const picked = page.locator(".family-picked");
        await expect(picked.locator(".section-heading h3")).toHaveText(
          `منتجات ${listed[0].name}`,
        );
        const f = families.find((x) => x.slug === listed[0].slug);
        const shown = await picked
          .locator(".product-card h3")
          .allTextContents();
        expect(shown.sort()).toEqual([...(f?.products ?? [])].sort());
        await expect(
          picked.getByRole("link", { name: "صفحة الأسرة ←" }),
        ).toHaveAttribute("href", `/producers/${listed[0].slug}`);
      }
      await page.goto("/");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    } finally {
      await pool.end();
    }
  });
}
