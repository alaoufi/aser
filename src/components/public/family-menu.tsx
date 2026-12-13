"use client";
import { useRouter } from "next/navigation";
import { T, useTx } from "@/components/site-texts";

type Family = { slug: string; name: string; regionName?: string | null };

/**
 * قائمة الأسر المنتجة في الرئيسية قائمة منسدلة «الاسم — المنطقة» (طلب المالك 2026-12-13)، بدل
 * الجدول. الاختيار يفتح صفحة الأسرة.
 */
export function FamilyMenu({ families }: { families: Family[] }) {
  const { txb } = useTx();
  const router = useRouter();
  return (
    <div className="family-menu">
      <label htmlFor="home-family-menu">
        <T k="home.familyList.title" />
      </label>
      <select
        id="home-family-menu"
        defaultValue=""
        onChange={(e) => {
          if (e.target.value)
            router.push(`/producers/${encodeURIComponent(e.target.value)}`);
        }}
      >
        <option value="" disabled>
          {txb("home.familyList.choose", { n: families.length })}
        </option>
        {[...families]
          .sort((a, b) => a.name.localeCompare(b.name, "ar"))
          .map((f) => (
            <option key={f.slug} value={f.slug}>
              {f.regionName
                ? `${f.name} — ${f.regionName.replace(/^منطقة\s+/, "")}`
                : f.name}
            </option>
          ))}
      </select>
    </div>
  );
}
