"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { T, useTx } from "@/components/site-texts";
import { setVisitRegion } from "@/lib/region-cookie";

type Option = { id: string; name: string };

/**
 * البحث العام (طلب المالك 2026-12-12): «بحث عام بكل الموقع» بدل «وش تطلب اليوم»، وبجانبه المنطقة
 * ثم المدينة (مدن المنطقة المختارة) ثم القسم، قوائم منسدلة. يفتح صفحة النتائج /search.
 * تغيير المنطقة في الرئيسية يحدّث مائدة اليوم أيضًا، كما كان «منطقتي».
 */
export function SiteSearch({
  regions,
  cities,
  categories,
  value = {},
  tableRegion,
}: {
  regions: Option[];
  cities: (Option & { regionId: string })[];
  categories: Option[];
  value?: { q?: string; region?: string; city?: string; category?: string };
  /** في الرئيسية: المنطقة تحدّث المائدة تحتها (?region=). */
  tableRegion?: boolean;
}) {
  const { txb } = useTx();
  const router = useRouter();
  const [region, setRegion] = useState(value.region ?? "");
  const [city, setCity] = useState(value.city ?? "");
  const [category, setCategory] = useState(value.category ?? "");
  const [pending, startTransition] = useTransition();
  // تبهيت النتائج القديمة حتى تصل الجديدة (ملاحظة المالك 2026-12-13: «الفلتر يتأخر في العرض»).
  useEffect(() => {
    if (!tableRegion) return;
    document.documentElement.toggleAttribute("data-filtering", pending);
    return () => document.documentElement.removeAttribute("data-filtering");
  }, [pending, tableRegion]);
  // في الرئيسية: المنطقة والمدينة والقسم تحصر الأسر والمائدة مباشرة، بطلب واحد للصفحة.
  function apply(next: { region: string; city: string; category: string }) {
    if (!tableRegion) return;
    const q = new URLSearchParams();
    if (next.region) q.set("region", next.region);
    if (next.city) q.set("city", next.city);
    if (next.category) q.set("category", next.category);
    const query = q.toString();
    startTransition(() =>
      router.replace(query ? `/?${query}` : "/", { scroll: false }),
    );
  }
  const regionCities = region
    ? cities.filter((c) => c.regionId === region)
    : cities;
  function pickRegion(next: string) {
    setRegion(next);
    setCity("");
    if (!tableRegion) return;
    setVisitRegion(next);
    apply({ region: next, city: "", category });
  }
  return (
    <form
      action="/search"
      className="site-search"
      autoComplete="off"
      role="search"
      aria-label={txb("search.label")}
    >
      <div className="site-search-row">
        <label className="site-search-text">
          <span className="sr-only">
            <T k="search.placeholder" />
          </span>
          <input
            type="search"
            name="q"
            autoComplete="off"
            maxLength={120}
            defaultValue={value.q ?? ""}
            placeholder={txb("search.placeholder")}
          />
        </label>
        <button
          className="button"
          type="submit"
          aria-label={txb("home.searchButton")}
        >
          <span className="hero-search-word">{txb("home.searchButton")}</span>
          <svg
            className="hero-search-icon"
            viewBox="0 0 24 24"
            width="20"
            height="20"
            aria-hidden="true"
          >
            <circle
              cx="11"
              cy="11"
              r="6.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <path
              d="m16 16 4.5 4.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
      <div className="site-search-filters">
        <label>
          <span className="sr-only">
            <T k="search.region" />
          </span>
          <select
            name="region"
            aria-label={
              tableRegion ? txb("search.regionHome") : txb("search.region")
            }
            value={region}
            onChange={(e) => pickRegion(e.target.value)}
          >
            <option value="">{txb("search.allRegions")}</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name.replace(/^منطقة\s+/, "")}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">
            <T k="search.city" />
          </span>
          <select
            name="city"
            aria-label={txb("search.city")}
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              apply({ region, city: e.target.value, category });
            }}
          >
            <option value="">{txb("search.allCities")}</option>
            {regionCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">
            <T k="search.category" />
          </span>
          <select
            name="category"
            aria-label={txb("search.category")}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              apply({ region, city, category: e.target.value });
            }}
          >
            <option value="">{txb("search.allCategories")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pending && (
        <p className="site-search-status" role="status">
          <T k="search.updating" />
        </p>
      )}
    </form>
  );
}
