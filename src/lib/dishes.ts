import { siteTextDefaults, type SiteTextKey } from "./site-texts";
/**
 * دليل الأكلات الشعبية: صفحة حقيقية لكل أكلة يبحث عنها الناس (جريش، مرقوق، قرصان…)، فيها تعريف
 * الأكلة ومكوناتها ومناسبتها ثم منتجات الأسر المنتجة منها. تظهر بها الأكلة في نتائج البحث بمحتوى
 * يقرؤه الزائر، بدل صفحة بحث فارغة حين لا يتوفر منتج.
 * الرابط: /akalat/<slug>، والـ slug اسم الأكلة بالعربية.
 */
export type Dish = {
  id: string;
  slug: string;
  name: string;
  /** كلمة البحث في المنتجات. */
  search: string;
  /** نوع الأكلة: يظهر فوق العنوان. */
  kind: string;
  /** أين تشتهر. */
  home: string;
  /** جملة التعريف: تظهر تحت العنوان وفي وصف الصفحة في نتائج البحث. */
  lead: string;
  what: string;
  ingredients: string;
  served: string;
};

/** الرابط وكلمة البحث ثابتان هنا؛ الاسم والتعريف وبقية النصوص من «نصوص الموقع» (dish.<id>.<field>). */
const DISH_IDS = [
  { id: "jareesh", slug: "جريش", search: "جريش" },
  { id: "qursan", slug: "قرصان", search: "قرصان" },
  { id: "marqooq", slug: "مرقوق", search: "مرقوق" },
  { id: "matazeez", slug: "مطازيز", search: "مطازيز" },
  { id: "kabsa", slug: "كبسة", search: "كبسة" },
  { id: "masoob", slug: "معصوب", search: "معصوب" },
  { id: "haneeni", slug: "حنيني", search: "حنيني" },
  { id: "kleija", slug: "كليجا", search: "كليجا" },
  { id: "maamoul", slug: "معمول", search: "معمول" },
  { id: "sambosa", slug: "سمبوسة", search: "سمبوسة" },
  { id: "halawiyat", slug: "حلويات", search: "حلويات" },
  { id: "khubz", slug: "خبز", search: "خبز" },
] as const;
type DishId = (typeof DISH_IDS)[number]["id"];
export type DishField =
  "name" | "kind" | "home" | "lead" | "what" | "ingredients" | "served";
const FIELDS: DishField[] = [
  "name",
  "kind",
  "home",
  "lead",
  "what",
  "ingredients",
  "served",
];
export const dishKey = (id: string, field: DishField) =>
  `dish.${id}.${field}` as SiteTextKey;
/** الأكلة بنصوصها: المعدَّلة من «نصوص الموقع» إن مُرِّرت، وإلا الأصلية. */
export function withTexts(
  base: (typeof DISH_IDS)[number],
  text: (key: SiteTextKey) => string = (k) => siteTextDefaults[k],
): Dish {
  const out = { slug: base.slug, search: base.search, id: base.id } as Dish;
  for (const f of FIELDS) out[f] = text(dishKey(base.id, f));
  return out;
}
export const DISHES: Dish[] = DISH_IDS.map((d) => withTexts(d));
/** كل الأكلات بالنصوص المعدَّلة (للصفحات التي تقرأ «نصوص الموقع»). */
export const dishesWith = (text: (key: SiteTextKey) => string) =>
  DISH_IDS.map((d) => withTexts(d, text));

/** رابط صفحة الأكلة. الاسم العربي يُرمَّز في الرابط. */
export const dishPath = (d: Pick<Dish, "slug">) =>
  `/akalat/${encodeURIComponent(d.slug)}`;

/** الأكلة من جزء الرابط (يصل مرمَّزًا أو لا) أو من كلمة بحث مطابقة لاسمها. */
export function findDish(value: string) {
  let slug = value.trim();
  try {
    slug = decodeURIComponent(slug);
  } catch {
    // ترميز ناقص: يُقارن كما هو.
  }
  return DISHES.find((d) => d.slug === slug || d.search === slug) ?? null;
}
