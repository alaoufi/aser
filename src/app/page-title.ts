import type { SiteTextKey } from "@/lib/site-texts";
import { getSiteTexts } from "@/server/settings";
import { textOf } from "@/app/text-of";

/**
 * عنوان الصفحة في تبويب المتصفح من «نصوص الموقع» (طلب المالك 2026-12-17: كل نص ظاهر قابل للتعديل).
 * يعود للنص الأصلي إن تعذرت قراءة النصوص، فلا يفشل رسم الصفحة بسبب العنوان.
 */
export async function pageTitle(
  key: SiteTextKey,
  vars?: Record<string, string | number>,
) {
  const texts = await getSiteTexts().catch(() => ({}));
  return textOf(texts)(key, vars);
}
