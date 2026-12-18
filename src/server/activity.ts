import { databaseConfigured, db } from "./db";

/**
 * أرقام الحركة (قرار المالك 2026-11-26): أرقام فقط، بلا أسماء عملاء ولا أسعار.
 * «عملية» = طلب قبلته الأسرة أو أكملته. لا يُحسب المرفوض ولا الملغى ولا المنتظر،
 * ولا طلب حساب مراجعة المتجر.
 */
// طلبات حسابات مراجعة المتجر لا تُحتسب أبدًا، ولو طلبها المراجع من الموقع نفسه (طلب المالك 2026-12-18:
// طلب «جريش بالدجاج (تجريبي)» كان يُحسب ضمن «طلب منفّذ»).
export const countedOrderSql = (alias = "o") =>
  `${alias}.status IN ('accepted','completed') AND ${alias}.request_hash<>'store-review' AND NOT EXISTS(SELECT 1 FROM jdatna.producer_profiles rv WHERE rv.id=${alias}.producer_id AND rv.review_only)`;

/**
 * تعريف واحد لما «يظهر» في الموقع، تستعمله إحصائيات الموقع ولوحة التحكم معًا (9.18.4.9، ملاحظة المالك
 * 2026-12-06: «المنتجات المعروضة 20 في الموقع و21 في الإدارة»). كما في «تصفح» نفسه:
 * - الأسرة الظاهرة: معتمدة، وليست حساب مراجعة متجر.
 * - المنتج المعروض: ظاهر وغير محذوف، لأسرة ظاهرة (ولو «غير متوفر اليوم»، فهو معروض بعلامته).
 */
export const listedFamilySql = (p = "p") =>
  `${p}.status='approved' AND NOT ${p}.review_only`;
export const listedProductSql = (x = "x") =>
  `${x}.visible AND ${x}.deleted_at IS NULL`;
/** الأعداد الثلاثة بالتعريف الواحد (جملة SELECT تُضمَّن في استعلام أكبر). */
export const platformCountsSql = `
  (SELECT count(*)::int FROM jdatna.producer_profiles p WHERE ${listedFamilySql()}) AS families,
  (SELECT count(*)::int FROM jdatna.products x
     JOIN jdatna.producer_profiles p ON p.id=x.producer_id
    WHERE ${listedFamilySql()} AND ${listedProductSql()}) AS products,
  (SELECT count(*)::int FROM jdatna.order_requests o
     JOIN jdatna.producer_profiles p ON p.id=o.producer_id AND ${listedFamilySql()}
    WHERE ${countedOrderSql()}) AS orders`;

export type ActivityTotals = {
  orders: number;
  families: number;
  products: number;
};

let cached: { at: number; value: ActivityTotals } | null = null;

/**
 * مربع الإحصائيات أسفل كل صفحة (قرار المالك 2026-11-27): الأسر المنتجة المعتمدة، والمنتجات المعروضة،
 * والطلبات المنفّذة. أرقام فقط. يُحفظ دقيقة في الذاكرة لأنه يُطلب مع كل صفحة.
 */
export async function activityTotals(): Promise<ActivityTotals> {
  const none = { orders: 0, families: 0, products: 0 };
  // بلا قاعدة (فحص السرعة) أو عند خطأ: لا يظهر المربع، ولا تتعطل الصفحة.
  if (!databaseConfigured()) return none;
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  try {
    const row = (
      await db().query<ActivityTotals>(`SELECT ${platformCountsSql}`)
    ).rows[0];
    const value = row ?? none;
    cached = { at: Date.now(), value };
    return value;
  } catch {
    return none;
  }
}

/** للاختبارات: يُحسب من جديد. */
export function resetActivityCache() {
  cached = null;
}
