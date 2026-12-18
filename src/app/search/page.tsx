import type { Metadata } from "next";
import { PageShare } from "@/components/public/page-share";
import Link from "next/link";
import { T } from "@/components/site-texts";
import { SiteSearch } from "@/components/public/site-search";
import { regionsOf } from "@/components/public/today-table";
import { ProducerCard, ProductCard } from "@/components/public/ui";
import {
  countProducts,
  activeCityIds,
  getCities,
  normalizeArabic,
  publicCategories,
  searchProducers,
  searchProducts,
  searchWords,
} from "@/server/catalog";
import { getSiteTexts } from "@/server/settings";
import { fillText } from "@/server/messages";
import { pageTitle } from "@/app/page-title";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: await pageTitle("x.misc.title.search"),
    // نتائج البحث لا تُفهرس؛ الصفحات نفسها مفهرسة.
    robots: { index: false, follow: true },
  };
}

/**
 * البحث العام (طلب المالك 2026-12-12: «بحث عام بكل الموقع، اي كلمة في الموقع سواء الاسر المنتجات
 * المدن المناطق»): صفحة نتائج مقسمة، تضيقها المنطقة والمدينة والقسم.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const val = (k: string) =>
    typeof raw[k] === "string" ? (raw[k] as string).slice(0, 120).trim() : "";
  const [cities, categories, texts, active] = await Promise.all([
    getCities(),
    publicCategories(),
    getSiteTexts(),
    activeCityIds(),
  ]);
  const regions = regionsOf(cities);
  // قيم القوائم من القائمة نفسها فقط؛ غيرها يُهمل.
  const region = regions.some((r) => r.id === val("region"))
    ? val("region")
    : "";
  const city = cities.some(
    (c) => c.id === val("city") && (!region || c.regionId === region),
  )
    ? val("city")
    : "";
  const category = categories.some((c) => c.id === val("category"))
    ? val("category")
    : "";
  const q = val("q");
  const filters = { q, region, city, category };
  const asked = Boolean(q || region || city || category);
  const words = searchWords(q);
  const matches = (name: string) => {
    const n = normalizeArabic(name);
    return words.length > 0 && words.every((w) => n.includes(w));
  };
  // كلمة هي اسم مكان (ملاحظة المالك 2026-12-13: «كتبت القصيم… ظهر منتج واحد والموجود فعلًا أسرة في
  // القصيم وعدد من المنتجات»): تصير فلتر المنطقة أو المدينة، فتظهر أسرها ومنتجاتها كلها، لا ما ذُكر
  // فيه الاسم نصًا فقط. يُطبَّق إن لم يختر الزائر منطقة أو مدينة، وكانت كل الكلمات في اسم مكان واحد.
  const bare = (name: string) => normalizeArabic(name.replace(/^منطقة\s+/, ""));
  const onlyPlace = <T extends { name: string }>(list: T[]) => {
    if (!words.length || region || city) return undefined;
    const exact = list.filter((x) => bare(x.name) === words.join(" "));
    const hits = exact.length ? exact : list.filter((x) => matches(x.name));
    return hits.length === 1 ? hits[0] : undefined;
  };
  const placeCity = onlyPlace(cities);
  const placeRegion = placeCity ? undefined : onlyPlace(regions);
  const query = placeCity
    ? { ...filters, q: "", city: placeCity.id }
    : placeRegion
      ? { ...filters, q: "", region: placeRegion.id }
      : filters;
  // بلا كلمة ولا فلتر: كل الأسر المنتجة (طلب المالك 2026-12-18: «حذف كلمة البحث يرجع لجميع الأسر»).
  const [products, total, producers] = asked
    ? await Promise.all([
        searchProducts(query),
        countProducts(query),
        searchProducers(query),
      ])
    : [[], 0, await searchProducers({})];
  // المدن والمناطق والأقسام بالاسم: روابط إلى تصفح ما فيها.
  const placeRegions = regions.filter((r) => matches(r.name));
  const placeCities = cities.filter((c) => matches(c.name)).slice(0, 12);
  const sections = categories.filter((c) => matches(c.name)).slice(0, 12);
  const browse = (extra: Record<string, string>) =>
    `/browse?${new URLSearchParams(
      Object.entries({ ...query, ...extra }).filter(([, v]) => v),
    )}`;
  const nothing =
    asked &&
    !products.length &&
    !producers.length &&
    !placeRegions.length &&
    !placeCities.length &&
    !sections.length;
  return (
    <div className="wrap search-page">
      <h1>
        <T k="search.title" />
      </h1>
      <PageShare page="search" />
      <SiteSearch
        regions={regions}
        cities={cities}
        categories={categories}
        value={filters}
        active={active}
        instant
      />
      <div className="search-results" aria-live="polite">
        {!asked && (
          <p className="search-hint">
            <T k="search.hint" />
          </p>
        )}
        {nothing && (
          <p className="search-hint" role="status">
            {fillText(texts["search.none"], { q })}
          </p>
        )}
        {(placeRegions.length > 0 || placeCities.length > 0) && (
          <section aria-labelledby="search-places" className="search-group">
            <h2 id="search-places">
              <T k="search.places" />
            </h2>
            <ul className="search-chips">
              {placeRegions.map((r) => (
                <li key={r.id}>
                  <Link href={`/browse?region=${encodeURIComponent(r.id)}`}>
                    {r.name}
                  </Link>
                </li>
              ))}
              {placeCities.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/browse?region=${encodeURIComponent(c.regionId)}&city=${encodeURIComponent(c.id)}`}
                  >
                    {c.name} <small>({c.regionName})</small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {sections.length > 0 && (
          <section aria-labelledby="search-sections" className="search-group">
            <h2 id="search-sections">
              <T k="search.sections" />
            </h2>
            <ul className="search-chips">
              {sections.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/browse?by=category&category=${encodeURIComponent(c.id)}`}
                  >
                    {c.icon} {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {producers.length > 0 && (
          <section aria-labelledby="search-families" className="search-group">
            <h2 id="search-families">
              {asked ? (
                <T k="search.families" vars={{ n: producers.length }} />
              ) : (
                <T k="search.allFamilies" vars={{ n: producers.length }} />
              )}
            </h2>
            <div className="producer-grid compact">
              {producers.slice(0, asked ? 12 : 24).map((p) => (
                <ProducerCard key={p.id} producer={p} />
              ))}
            </div>
          </section>
        )}
        {products.length > 0 && (
          <section aria-labelledby="search-products" className="search-group">
            <div className="section-heading">
              <h2 id="search-products">
                <T k="search.products" vars={{ n: total }} />
              </h2>
              {total > products.length && (
                <Link className="text-link" href={browse({})}>
                  <T k="search.allProducts" />
                </Link>
              )}
            </div>
            <div className="product-grid">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
