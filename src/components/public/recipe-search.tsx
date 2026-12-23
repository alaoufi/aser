"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ReactNode } from "react";

/**
 * بحث مكتبة الطبخات الفوري (طلب المالك 2026-12-23: «بدون كلمة ابحث، كل ما كتب كلمة تعدلت النتائج»):
 * النتائج تتحدث بعد توقف قصير عن الكتابة دون إعادة تحميل الصفحة، فيبقى المؤشر في خانة البحث.
 * الترتيب والتصنيف يرسلان النموذج نفسه، فتبقى الكلمة والاختيار الآخر معها.
 */
export function RecipeSearchForm({
  q,
  label,
  children,
}: {
  q: string;
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, start] = useTransition();
  useEffect(() => () => clearTimeout(timer.current), []);
  function go() {
    clearTimeout(timer.current);
    const el = form.current;
    if (!el) return;
    const params = new URLSearchParams();
    for (const [k, v] of new FormData(el)) {
      const value = String(v).trim();
      if (value) params.set(k, value);
    }
    const query = params.toString();
    start(() =>
      router.replace(query ? `/recipes?${query}` : "/recipes", {
        scroll: false,
      }),
    );
  }
  return (
    <form
      ref={form}
      action="/recipes"
      className="recipes-search"
      role="search"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
    >
      <input
        type="search"
        name="q"
        defaultValue={q}
        maxLength={80}
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        onChange={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(go, 300);
        }}
      />
      {children}
    </form>
  );
}
