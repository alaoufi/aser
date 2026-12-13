"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { T, useTx } from "@/components/site-texts";

type Family = {
  slug: string;
  name: string;
  cityName?: string | null;
  regionName?: string | null;
};

/**
 * قائمة الأسر المنتجة في الرئيسية (طلب المالك 2026-12-13): منسدلة، كل أسرة في سطر واحد بخط أصغر:
 * الاسم ثم المدينة والمنطقة. قائمة الجوال الأصلية تكبّر الخط وتلفّ السطر، فهذه قائمة من الموقع نفسه،
 * والاختيار رابط لصفحة الأسرة.
 */
export function FamilyMenu({ families }: { families: Family[] }) {
  const { txb } = useTx();
  const [open, setOpen] = useState(false);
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
        <span>{txb("home.familyList.choose", { n: families.length })}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul id="home-family-menu" className="family-menu-list">
          {[...families]
            .sort((a, b) => a.name.localeCompare(b.name, "ar"))
            .map((f) => (
              <li key={f.slug}>
                <Link href={`/producers/${encodeURIComponent(f.slug)}`}>
                  <strong>{f.name}</strong>
                  {place(f) && <small>{place(f)}</small>}
                </Link>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
