import {
  siteTextDefaults,
  type SiteTextKey,
  type SiteTexts,
} from "@/lib/site-texts";

/**
 * قارئ «نصوص الموقع» لصفحات الخادم: للخصائص (aria-label وplaceholder وtitle) والنصوص المركّبة.
 * لا يُخفى: يعود للنص الأصلي إن حذفته الإدارة، ويملأ {المتغيرات} كما يفعل txb في المتصفح.
 */
export function textOf(texts: Partial<SiteTexts>) {
  return (key: SiteTextKey, vars?: Record<string, string | number>) => {
    const text = texts[key] || siteTextDefaults[key];
    return vars
      ? text.replace(/\{(\w+)\}/g, (m, name: string) =>
          name in vars ? String(vars[name]) : m,
        )
      : text;
  };
}
