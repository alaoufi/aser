import { getCategories } from "./catalog";
import { categoryLabel } from "../lib/category-label";

/** تصنيفات الطبخة = أقسام الأكلات الظاهرة (طلب المالك 2026-12-20)، بالاسم الكامل للقسم الفرعي. */
export async function recipeCategoryOptions() {
  const all = await getCategories();
  return all.map((c) => ({ id: c.id, label: categoryLabel(c, all) }));
}
