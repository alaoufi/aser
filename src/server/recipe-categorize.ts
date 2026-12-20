import { normalizeArabic } from "./catalog";
import type { Category } from "../lib/types";

/**
 * اقتراح تصنيف للطبخة من أقسام الموقع نفسها (طلب المالك 2026-12-20: «صنّف الطبخات الموجودة حسب أقسامها»).
 * يطابق كلمات اسم الطبخة مع كلمات أسماء الأقسام، ومع قائمة أسماء أطباق معروفة تشير إلى كلمة في اسم القسم.
 * لا يقترح شيئًا إن لم يجد تطابقًا واضحًا، فتبقى الطبخة للتصنيف اليدوي.
 */
const DISHES: Record<string, string[]> = {
  ارز: [
    "كبسه",
    "مندي",
    "مضغوط",
    "مظبي",
    "برياني",
    "بخاري",
    "رز",
    "مقلوبه",
    "صياديه",
    "زربيان",
    "مكبوس",
    "مجبوس",
    "حنيذ",
  ],
  جريش: ["جريش", "قرصان", "مرقوق", "مطازيز", "مراصيع", "مصابيب", "مرقوك"],
  مخبوزات: [
    "خبز",
    "فطاير",
    "فطائر",
    "فطيره",
    "سمبوسه",
    "بيتزا",
    "معجنات",
    "شريك",
    "تميس",
    "كعك",
    "صامولي",
    "توست",
    "كرواسون",
  ],
  حلويات: [
    "حلا",
    "حلى",
    "حلويات",
    "كيك",
    "كيكه",
    "كنافه",
    "بسبوسه",
    "لقيمات",
    "معمول",
    "عصيده",
    "حنيني",
    "ساقو",
    "مهلبيه",
    "بودينغ",
    "بودنغ",
    "حلاوه",
    "تشيز",
    "دونات",
    "كوكيز",
  ],
  تمور: ["تمر", "تمور", "دبس", "كليجا"],
  عسل: ["عسل"],
  سمن: ["سمن"],
  مخللات: ["مخلل", "مخللات", "مربى", "مربي"],
  بهارات: ["بهارات", "بهار", "خلطه", "دقوس"],
  قهوه: ["قهوه"],
  شاهي: ["شاي", "شاهي"],
  بارده: ["عصير", "سوبيا", "موهيتو", "سموذي", "ايس", "ليمونيه"],
  مشروبات: ["عصير", "مشروب", "سوبيا", "موهيتو", "سموذي", "ميلك"],
  تراثيه: [
    "معكرونه",
    "مكرونه",
    "باستا",
    "شوربه",
    "مرق",
    "صالونه",
    "مطبق",
    "هريس",
    "ملوخيه",
    "مسقعه",
    "كفته",
    "كباب",
    "مشويات",
    "فول",
    "عدس",
    "معصوب",
    "مفروكه",
    "سليق",
    "مثلوثه",
  ],
};
/** كلمات عامة (لحم، دجاج…) تُرجّح «الأكلات الشعبية والتراثية» (بكلمة «التراثية» لا «الشعبية» المشتركة مع الحلويات) بوزن أقل، فلا تغلب اسم الطبق نفسه («مندي دجاج» أرز). */
const GENERIC: Record<string, string[]> = {
  تراثيه: ["دجاج", "لحم", "سمك", "روبيان", "خضار", "سلطه", "كبده"],
};
const STOP = new Set([
  "منتجات",
  "اخري",
  "اخرى",
  "المسموح",
  "مسموح",
  "بها",
  "مستلزماتها",
  "ومستلزماتها",
  "مشتقاتها",
  "ومشتقاتها",
  "المنزليه",
  "منزليه",
  "البلديه",
  "بلديه",
  "الغذائيه",
  "غذائيه",
  "اكلات",
  "الاكلات",
]);

const words = (text: string) =>
  normalizeArabic(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => (w.startsWith("وال") && w.length > 5 ? w.slice(3) : w))
    .map((w) => (w.startsWith("ال") && w.length > 4 ? w.slice(2) : w))
    .map((w) => (w.startsWith("بال") && w.length > 5 ? w.slice(3) : w))
    .filter((w) => w.length >= 2);

/** أفضل قسم للطبخة من اسمها، أو null. الأقسام بترتيب الشجرة، والتعادل يذهب للأدق (الفرعي) ثم للأول. */
export function suggestRecipeCategory(
  title: string,
  categories: Pick<Category, "id" | "name" | "parentId">[],
): string | null {
  const t = words(title);
  if (!t.length) return null;
  const has = (w: string) =>
    t.some((x) => x === w || (w.length >= 4 && x.startsWith(w)));
  const hint = (table: Record<string, string[]>, weight: number) =>
    Object.entries(table)
      .filter(([, dishes]) => dishes.some(has))
      .map(([key]) => ({ key, weight, dishes: DISHES[key] ?? [] }));
  const hints = [...hint(DISHES, 2), ...hint(GENERIC, 1)];
  let best: { id: string; score: number; depth: number } | null = null;
  const depthOf = (c: { parentId?: string | null }) => (c.parentId ? 1 : 0);
  for (const c of categories) {
    const name = words(c.name).filter((w) => w.length >= 3 && !STOP.has(w));
    let score = 0;
    for (const w of name) if (has(w)) score += 3;
    // القسم يطابق الإشارة إن كان في اسمه كلمتها (أرز، حلويات…) أو اسم طبق من أطباقها («حلا»).
    for (const { key, weight, dishes } of hints)
      if (
        name.some(
          (w) =>
            w === key ||
            w.startsWith(key) ||
            key.startsWith(w) ||
            dishes.includes(w),
        )
      )
        score += weight;
    if (
      score > 0 &&
      (!best ||
        score > best.score ||
        (score === best.score && depthOf(c) > best.depth))
    )
      best = { id: c.id, score, depth: depthOf(c) };
  }
  return best?.id ?? null;
}
