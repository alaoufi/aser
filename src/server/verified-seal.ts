/**
 * رابط «عرض التحقق» لشهادة جدتنا من خدمة ختم المركز السعودي للأعمال (العامة، المصمَّمة للتضمين).
 * الرابط يحمل رمزًا مؤقتًا (vt) تصدره المنصة لساعات، فيُحفظ في الذاكرة ساعة ثم يُجدَّد.
 */
/** رقم الشهادة الأولى (على jdatna.com)؛ للتوثيق فقط. الرقم المعتمد يُقرأ من الختم نفسه. */
export const VERIFICATION_NUMBER = "0000346762";
/**
 * رمز الختم (data-token) من كود ختم المنصة. الجديد أرسله المالك 2026-12-07 («هذا رابط التوثيق الجديد»)
 * للتوثيق المقدَّم على jdtna.sa. الرمز يحدد ختم جدتنا، فرقم الشهادة يُؤخذ من رد الختم نفسه.
 */
export const SEAL_TOKEN = "SVJLMWkxc1VmUy9rNGpSOTk2cUFmdz09";
export const VERIFICATION_INQUIRY =
  "https://eauthenticate.saudibusiness.gov.sa/inquiry";
const SEAL_URL = `https://eauthenticate.saudibusiness.gov.sa/EAuthSealApi/seal?token=${SEAL_TOKEN}&lang=ar&pos=bottom`;
const DETAILS =
  /https:\/\/eauthenticate\.saudibusiness\.gov\.sa\/certificate-details\/(\d{10})\?vt=[A-Za-z0-9._-]+/;
const HOUR = 3_600_000;
let cached: { url: string; at: number } | null = null;

/**
 * رابط «بيانات الشهادة» من رد ختم جدتنا (المطلوب برمزنا). يُقبل رقم الشهادة الذي يعيده الختم، لأن الرمز
 * يحدد ختمنا، فتغيّر الرقم مع التوثيق الجديد لا يوقف الرابط. ويُرفض أي رابط ليس لصفحة شهادة في المنصة.
 * يُختبر بمحاكاة fetch.
 */
export function linkFromSeal(html: string) {
  const m = DETAILS.exec(html.replace(/&amp;/g, "&"));
  return m ? m[0] : null;
}

export async function sealLink(now = Date.now()): Promise<string> {
  if (cached && now - cached.at < HOUR) return cached.url;
  try {
    const r = await fetch(SEAL_URL, {
      headers: { Referer: "https://jdtna.sa/" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    const url = r.ok ? linkFromSeal(await r.text()) : null;
    if (url) {
      cached = { url, at: now };
      return url;
    }
  } catch {
    // المنصة لا ترد: صفحة الاستعلام.
  }
  return cached?.url ?? VERIFICATION_INQUIRY;
}

export function resetSealCache() {
  cached = null;
}
