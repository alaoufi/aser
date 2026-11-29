"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";

/**
 * زر «مائدة الأسرة» في صفحة المنتج (9.18.2.6، اختيار المالك B): الزر يكبر ويصير المائدة.
 * نبدأ View Transition بأنفسنا: الزر يحمل الاسم family-table، ثم ننتقل وننتظر ظهور المائدة
 * ونمرّرها إلى أعلى الشاشة قبل أن يلتقط المتصفح الحالة الجديدة، فتتحرك إلى مكانها الصحيح.
 * بلا دعم للمتصفح أو بضغطة مع Ctrl/⌘ يبقى الرابط عاديًا. ومع تقليل الحركة لا تتحرك المائدة،
 * بل تظهر بتلاشٍ هادئ في مكانها (family-table.css)، كما توصي Impeccable: حركة أهدأ لا انعدامها.
 */
const NAME = "family-table";
// المتصفح يوقف requestAnimationFrame أثناء التقاط الحالة، فننتظر بـ setTimeout، ولا نتجاوز مهلته (4 ثوانٍ).
const WAIT_MS = 3000;

function waitForTable(path: string): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const started = performance.now();
    const look = () => {
      const el = document.getElementById(NAME);
      if (location.pathname === path && el) return resolve(el);
      if (performance.now() - started > WAIT_MS) return resolve(null);
      setTimeout(look, 16);
    };
    look();
  });
}

export function FamilyTableLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      typeof document.startViewTransition !== "function"
    )
      return;
    event.preventDefault();
    const button = event.currentTarget;
    const path = new URL(href, location.href).pathname;
    button.style.viewTransitionName = NAME;
    const transition = document.startViewTransition(async () => {
      button.style.viewTransitionName = "";
      router.push(href, { scroll: false });
      const table = await waitForTable(path);
      if (!table) return;
      table.style.viewTransitionName = NAME;
      table.scrollIntoView({ block: "start", behavior: "instant" });
    });
    transition.finished.finally(() => {
      const table = document.getElementById(NAME);
      if (table) table.style.viewTransitionName = "";
    });
  }

  return (
    <Link className={className} href={href} onClick={onClick}>
      {children}
    </Link>
  );
}
