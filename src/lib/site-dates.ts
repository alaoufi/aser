/**
 * تاريخ إضافة المنتج ووقتها، وتاريخ تسجيل الأسرة (طلب المالك 2026-12-13): بتوقيت الرياض،
 * بالأرقام الإنجليزية كبقية الموقع.
 */
const zone = { timeZone: "Asia/Riyadh" } as const;

export function siteDate(value: string | Date | null | undefined) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    ...zone,
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function siteDateTime(value: string | Date | null | undefined) {
  const day = siteDate(value);
  if (!day) return "";
  const time = new Intl.DateTimeFormat("ar-SA-u-nu-latn", {
    ...zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value as string));
  return `${day}، ${time}`;
}
