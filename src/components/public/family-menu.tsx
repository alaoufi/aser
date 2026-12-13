"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { T, useTx } from "@/components/site-texts";

type Family = {
  slug: string;
  name: string;
  cityName?: string | null;
  regionName?: string | null;
};

/**
 * قائمة الأسر المنتجة في الرئيسية (طلب المالك 2026-12-13): منسدلة، كل أسرة في سطر واحد بخط أصغر:
 * الاسم ثم المدينة والمنطقة. قائمة الجوال الأصلية تكبّر الخط وتلفّ السطر، فهذه قائمة من الموقع نفسه.
 * اختيار الأسرة يُظهر منتجاتها تحت القائمة في الرئيسية (?family=)، والمنتجات مخفية قبله.
 */
export function FamilyMenu({
  families,
  selected,
}: {
  families: Family[];
  selected?: string;
}) {
  const { txb } = useTx();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const current = families.find((f) => f.slug === selected);
  function pick(slug: string) {
    setOpen(false);
    const q = new URLSearchParams(params.toString());
    q.set("family", slug);
    start(() => router.replace(`${path}?${q}#family-products`));
  }
  const box = useRef<HTMLDivElement>(null);
  // يُغلق بالضغط خارجه أو بزر Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const place = (f: Family) =>
    [f.cityName, f.regionName?.replace(/^منطقة\s+/, "")]
      .filter(Boolean)
      .join("، ");
  return (
    <div className="family-menu" ref={box}>
      <span className="family-menu-title" id="home-family-menu-title">
        <T k="home.familyList.title" />
      </span>
      <button
        type="button"
        className="family-menu-toggle"
        aria-expanded={open}
        aria-controls="home-family-menu"
        aria-labelledby="home-family-menu-title"
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          {current
            ? current.name
            : txb("home.familyList.choose", { n: families.length })}
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id="home-family-menu" className="family-menu-list">
          {[...families]
            .sort((a, b) => a.name.localeCompare(b.name, "ar"))
            .map((f) => (
              <li key={f.slug}>
                <button
                  type="button"
                  data-slug={f.slug}
                  aria-current={f.slug === selected || undefined}
                  onClick={() => pick(f.slug)}
                >
                  <strong>{f.name}</strong>
                  {place(f) && <small>{place(f)}</small>}
                </button>
              </li>
            ))}
        </ul>
      )}
      {pending && (
        <p className="site-search-status" role="status">
          <T k="search.updating" />
        </p>
      )}
    </div>
  );
}
