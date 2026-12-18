/**
 * يحوّل الروابط المكتوبة داخل نص إلى روابط تُضغط (ملاحظة المالك 2026-12-18: «الرابط داخل النص لا يعمل كرابط»).
 * http وhttps فقط، وتُفتح في نافذة جديدة. علامات الترقيم في آخر الرابط لا تدخل فيه.
 */
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

export function Linkify({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        const trail = part.match(/[.,،؛:!?)\]]+$/)?.[0] ?? "";
        const href = trail ? part.slice(0, -trail.length) : part;
        return (
          <span key={`${i}-${href}`}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              dir="ltr"
              style={{ overflowWrap: "anywhere" }}
            >
              {href}
            </a>
            {trail}
          </span>
        );
      })}
    </>
  );
}
