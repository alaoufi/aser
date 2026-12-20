import { db } from "./db";
import { getCategories } from "./catalog";
import { categoryLabel } from "../lib/category-label";

/** تصنيفات الطبخة = أقسام الأكلات الظاهرة (طلب المالك 2026-12-20)، بالاسم الكامل للقسم الفرعي. */
export async function recipeCategoryOptions() {
  const all = await getCategories();
  return all.map((c) => ({ id: c.id, label: categoryLabel(c, all) }));
}

/**
 * فلتر المكتبة بالتصنيف (طلب المالك 2026-12-20): الأقسام التي عليها طبخات منشورة فقط، بعددها.
 * القسم الأب يُحسب فيه ما في أقسامه الفرعية، فاختياره يعرضها كلها.
 */
export async function recipeCategoryFilter() {
  const [all, used] = await Promise.all([
    getCategories(),
    db().query(
      `SELECT category_id AS id,count(*)::int AS n FROM jdatna.recipes
       WHERE status='approved' AND category_id IS NOT NULL GROUP BY category_id`,
    ),
  ]);
  const byId = new Map(all.map((c) => [c.id, c]));
  const counts = new Map<string, number>();
  for (const { id, n } of used.rows as { id: string; n: number }[]) {
    const seen = new Set<string>();
    for (let c = byId.get(id); c && !seen.has(c.id);) {
      seen.add(c.id);
      counts.set(c.id, (counts.get(c.id) ?? 0) + n);
      c = c.parentId ? byId.get(c.parentId) : undefined;
    }
  }
  return all
    .filter((c) => counts.has(c.id))
    .map((c) => ({
      id: c.id,
      label: categoryLabel(c, all),
      n: counts.get(c.id) ?? 0,
    }));
}
