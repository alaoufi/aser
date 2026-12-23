"use client";
import { T, useTx } from "@/components/site-texts";
import { useRouter } from "next/navigation";
import type { SiteTemplate } from "@/server/settings";

/** الزائر يختار شكل الموقع؛ يُحفظ في جهازه ويتقدم على اختيار الإدارة الافتراضي. */
export function TemplateSwitcher({
  current,
  className,
  compact = false,
}: {
  current: SiteTemplate;
  className?: string;
  /**
   * رأس الشاشات العريضة: القالبان الأصليان فقط كما كان، فلا يتجاوز الرأس عرض الشاشة (2026-12-23)؛ والقوالب
   * الأربعة في زر المظهر وقائمة الجوال و«معلوماتي ← المظهر».
   */
  compact?: boolean;
}) {
  const router = useRouter();
  const { txb } = useTx();
  const pick = (template: SiteTemplate) => {
    document.cookie = `jdatna_template=${template}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  };
  return (
    <fieldset className={`template-switcher ${className ?? ""}`}>
      <legend>
        <T k="c.template.t1" />
      </legend>
      {(
        [
          ["classic", txb("x.widgets.template.classic")],
          ["najdi", txb("x.widgets.template.najdi")],
          ["modern", txb("x.widgets.template.modern")],
          ["gate", txb("x.widgets.template.gate")],
        ] as const
      )
        .filter(([id]) => !compact || id === "classic" || id === "najdi")
        .map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={current === id}
            onClick={() => pick(id)}
          >
            {label}
          </button>
        ))}
    </fieldset>
  );
}
