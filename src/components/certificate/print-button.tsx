"use client";
/**
 * حفظ الشهادة PDF أو طباعتها من نافذة الطباعة في المتصفح. اسم الملف المحفوظ يأخذه المتصفح من عنوان
 * الصفحة، فيُجعل وقت الطباعة «شهادة تميز - اسم الأسرة» (طلب المالك 2026-11-30)، ثم يعود كما كان.
 */
export function PrintButton({
  label,
  fileName,
}: {
  label: string;
  fileName?: string;
}) {
  return (
    <button
      type="button"
      className="button"
      onClick={() => {
        const before = document.title;
        if (fileName) document.title = fileName.replace(/[\\/:*?"<>|]/g, "");
        window.print();
        document.title = before;
      }}
    >
      {label}
    </button>
  );
}
