/** الاسم المؤقت لمن سجّل دون اسم (لا يُعرض في الإشعارات بوصفه اسمًا، ملاحظة المالك 2026-12-18). */
export const DEFAULT_MEMBER_NAME = "عضو جديد";
/** اسم العضو إن كان معروفًا، وإلا "" (الفارغ والاسم المؤقت غير معروفين). */
export function knownName(name: string | null | undefined) {
  const n = (name ?? "").trim();
  return n && n !== DEFAULT_MEMBER_NAME ? n : "";
}
