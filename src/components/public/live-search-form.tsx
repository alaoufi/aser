"use client";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useTransition,
  type FormHTMLAttributes,
  type ReactNode,
} from "react";

/**
 * نموذج بحث فوري بلا زر (طلب المالك 2026-12-23: «عدسة البحث تُحذف، وإذا كتب يفلتر مباشرة… أي مكان فيه بحث
 * نفس الإجراء»): الكتابة تطبّق بعد توقف قصير، وأي قائمة منسدلة تطبّق فورًا، دون إعادة تحميل الصفحة فيبقى
 * المؤشر في الخانة. Enter يطبّق فورًا. الرابط يتحدث بالفلاتر فيُشارك، والطلب الأحدث يحل محل ما قبله.
 */
export function LiveSearchForm({
  action,
  children,
  delay = 300,
  ...rest
}: {
  /** الصفحة التي تعرض النتائج، مثل /browse. */
  action: string;
  children: ReactNode;
  delay?: number;
} & Omit<
  FormHTMLAttributes<HTMLFormElement>,
  "action" | "onSubmit" | "onChange"
>) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, start] = useTransition();
  useEffect(() => () => clearTimeout(timer.current), []);
  // تبهيت النتائج القديمة حتى تصل الجديدة، كما في بحث الرئيسية.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-filtering", pending);
    return () => document.documentElement.removeAttribute("data-filtering");
  }, [pending]);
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
      router.replace(query ? `${action}?${query}` : action, { scroll: false }),
    );
  }
  function later(ms: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(go, ms);
  }
  return (
    <form
      {...rest}
      ref={form}
      action={action}
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        go();
      }}
      onChange={(e) => {
        const target = e.target as HTMLElement;
        // الكتابة بعد توقف قصير؛ القوائم بعد أن تحدّث حقولها التابعة (المدن تتبع المنطقة).
        if (target instanceof HTMLInputElement && target.type !== "hidden")
          later(target.type === "search" || target.type === "text" ? delay : 0);
        else if (target instanceof HTMLSelectElement) later(0);
      }}
    >
      {children}
    </form>
  );
}
