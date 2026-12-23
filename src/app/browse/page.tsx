import { REGION_COOKIE } from "@/lib/region-cookie";
import { LiveSearchForm } from "@/components/public/live-search-form";
import { PageShare } from "@/components/public/page-share";
import { T } from "@/components/site-texts";
import { textOf } from "@/app/text-of";
import { productStatusLabels } from "@/lib/site-texts";
import { MineBar } from "@/components/public/mine-bar";
import { pageMemberScope } from "@/server/page-member";
import { AdSlot } from "@/components/public/ad-slot";
import { categoryLabel } from "@/lib/category-label";
import { LocationFields } from "@/components/public/location-fields";
import type { Metadata } from "next";
import { openGraph } from "@/lib/seo";
import { dishPath, findDish } from "@/lib/dishes";
import { cookies } from "next/headers";
import { RegionPicker } from "@/components/public/region-picker";
import { regionsOf } from "@/components/public/today-table";
import Link from "next/link";
import {
  browseLists,
  countProducts,
  PAGE_SIZE,
  getCategories,
  publicCategories,
  getCities,
  getProducer,
  normalizeArabic,
  searchProducers,
  searchProducts,
  searchWords,
} from "@/server/catalog";
import { EmptyState, ProducerCard, ProductCard } from "@/components/public/ui";
import { understandFood } from "@/lib/food-intent";
import { UnderstoodRequest } from "@/components/public/understood-request";
import { getSiteTexts } from "@/server/settings";
import { pageTitle } from "@/app/page-title";
import { dialectWords, learnUnknownWords } from "@/server/dialect";
// عنوان التبويب يتبع القسم أو الأسرة المنتجة المفتوحة.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const raw = await searchParams;
  const one = (k: string) =>
    typeof raw[k] === "string" ? (raw[k] as string).trim() : "";
  const category = one("category"),
    producer = one("producer"),
    region = one("region"),
    q = one("q").slice(0, 60);
  // عنوان ووصف بكلمات البحث الدلالية، ورابط معتمد واحد لكل صفحة بحث (لا تكرار في الفهرس).
  // tab: عنوان التبويب من «نصوص الموقع»؛ عنوان المشاركة (openGraph) يبقى كما هو.
  const page = (
    title: string,
    description: string,
    canonical: string,
    tab: string = title,
  ) => ({
    title: tab,
    description,
    alternates: { canonical },
    openGraph: openGraph({ title, description, url: canonical }),
  });
  if (category) {
    const found = (await getCategories()).find((c) => c.id === category);
    if (found)
      return page(
        await pageTitle("seo.browse.categoryShare", { name: found.name }),
        await pageTitle("seo.browse.categoryDescription", { name: found.name }),
        `/browse?category=${encodeURIComponent(found.id)}`,
        await pageTitle("x.misc.title.browseCategory", { name: found.name }),
      );
  }
  if (producer) {
    const found = await getProducer(producer);
    if (found)
      return page(
        await pageTitle("seo.browse.familyShare", { name: found.name }),
        await pageTitle("seo.browse.familyDescription", {
          name: found.name,
          city: found.cityName,
        }),
        `/browse?producer=${encodeURIComponent(found.slug)}`,
        await pageTitle("x.misc.title.browseFamily", { name: found.name }),
      );
  }
  if (region) {
    const found = (await getCities()).find((c) => c.regionId === region);
    if (found)
      return page(
        await pageTitle("seo.browse.regionShare", { region: found.regionName }),
        await pageTitle("seo.browse.regionDescription", {
          region: found.regionName,
        }),
        `/browse?region=${encodeURIComponent(region)}`,
        await pageTitle("x.misc.title.browseRegion", {
          region: found.regionName,
        }),
      );
  }
  if (q) {
    // البحث باسم أكلة لها صفحة في الدليل: الرابط المعتمد صفحتها، فلا تتنافس صفحتان على الكلمة نفسها.
    const dish = findDish(q);
    return page(
      await pageTitle("seo.browse.queryShare", { q }),
      await pageTitle("seo.browse.queryDescription", { q }),
      dish ? dishPath(dish) : `/browse?q=${encodeURIComponent(q)}`,
      await pageTitle("x.misc.title.browseQuery", { q }),
    );
  }
  return page(
    await pageTitle("seo.browse.share"),
    await pageTitle("seo.browse.description"),
    "/browse",
    await pageTitle("x.misc.title.browse"),
  );
}
export const dynamic = "force-dynamic";

// أربع طرق للبحث: بالكلمة، المتاح الآن، منتجات أسرة، منتجات قسم.
const modes = [
  ["word", "x.pages.browse.modeWord"],
  ["available", "x.pages.browse.modeAvailable"],
  ["family", "x.pages.browse.modeFamily"],
  ["category", "x.pages.browse.modeCategory"],
] as const;
type Mode = (typeof modes)[number][0];

export default async function Browse({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const val = (k: string) =>
    typeof raw[k] === "string" ? (raw[k] as string) : "";
  const legacy = val("in") === "families" ? "family" : "";
  const by: Mode = modes.some(([key]) => key === val("by"))
    ? (val("by") as Mode)
    : (legacy as Mode) ||
      (val("producer") ? "family" : val("category") ? "category" : "word");
  const statusParam = val("status") || (by === "available" ? "available" : "");
  // النطاق: المنطقة المختارة في الرابط، وإلا المحفوظة في الجهاز (تُحدَّد تلقائيًا من الموقع).
  const regionParam = typeof raw.region === "string" ? raw.region : undefined;
  const savedRegion = (await cookies()).get(REGION_COOKIE)?.value ?? "";
  // التفاهم: جملة طلب بكلام العميل («أبي غدا لعشرة بالرياض بميزانية 300») تُفهم قبل البحث:
  // الأكلة تصير كلمة البحث، والمكان يصير النطاق. الكلمة الواحدة تبقى بحثًا عاديًا.
  const asked = val("q").trim();
  const [knownCities, knownCategories, dialect] = await Promise.all([
    getCities(),
    publicCategories(),
    asked ? dialectWords() : null,
  ]);
  const understood =
    asked && !val("producer") && !val("category")
      ? understandFood(asked, {
          cities: knownCities,
          categories: knownCategories,
          dialect: dialect ?? undefined,
        })
      : null;
  // «كلمات اللهجة»: ما لم يُفهم يُعدّ جذورًا فقط للإدارة (لا يؤخر الصفحة ولا يعطلها).
  if (understood?.unknown.length) void learnUnknownWords(understood.unknown);
  const request = understood?.isRequest ? understood : null;
  const scope = await pageMemberScope(raw.mine);
  const filters = {
    q: request ? request.search : asked,
    city: request?.place?.cityId ?? val("city"),
    region: request?.place?.regionId ?? regionParam ?? savedRegion,
    category: val("category"),
    status: statusParam === "all" ? "" : statusParam,
    include: statusParam === "all" ? "all" : "",
    delivery: val("delivery"),
    producer: val("producer"),
    mine: scope.filters,
  };
  // الترقيم: كانت الصفحة تعرض أول 24 منتجًا فقط بلا انتقال، والعدد الظاهر 24 وإن زادت المطابقة
  // (فحص الفلاتر 2026-11-25).
  const pageNo = Math.max(
    1,
    Math.min(1000, Number.parseInt(val("page"), 10) || 1),
  );
  const productFilters = {
    ...(request ? { ...filters, match: "any" } : filters),
    page: pageNo,
  };
  const texts = await getSiteTexts();
  const txb = textOf(texts);
  const showFamilyDirectory = by === "family" && !filters.producer;
  const showCategoryDirectory = by === "category" && !filters.category;
  const listProducts = !showFamilyDirectory && !showCategoryDirectory;
  // منتجات المنطقة أولًا، ثم ما يُشحن لكل المناطق (دون تكرار). منتجات أسرة بعينها لا تُقيَّد بالمنطقة.
  const scoped =
    listProducts &&
    !filters.producer &&
    Boolean(filters.region || filters.city);
  const [
    allCategories,
    categories,
    cities,
    lists,
    products,
    families,
    family,
    nationwide,
    total,
  ] = await Promise.all([
    getCategories(),
    publicCategories(),
    getCities(),
    browseLists({ region: filters.region, city: filters.city }),
    listProducts ? searchProducts(productFilters) : Promise.resolve([]),
    by === "word" && filters.q && !filters.producer
      ? searchProducers({
          q: filters.q,
          city: filters.city,
          region: filters.region,
          category: filters.category,
          delivery: filters.delivery,
        })
      : Promise.resolve([]),
    filters.producer ? getProducer(filters.producer) : Promise.resolve(null),
    scoped
      ? searchProducts({
          ...filters,
          region: "",
          city: "",
          scope: "kingdom",
          notRegion: filters.city ? "" : filters.region,
          notCity: filters.city,
        })
      : Promise.resolve([]),
    listProducts ? countProducts(productFilters) : Promise.resolve(0),
  ]);
  const regions = regionsOf(cities);
  const regionName =
    cities.find((c) => c.id === filters.city)?.name ??
    regions.find((r) => r.id === filters.region)?.name ??
    "";
  const pages = Math.ceil(total / PAGE_SIZE);
  const pageHref = (n: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(raw))
      if (typeof v === "string" && v && k !== "page") qs.set(k, v);
    if (n > 1) qs.set("page", String(n));
    const s = qs.toString();
    return s ? `/browse?${s}` : "/browse";
  };
  // توسيع الدائرة: لا نتائج بكل الكلمات ← يكفي تطابق أي كلمة، ويشمل غير المتوفر.
  const widened =
    listProducts && filters.q && !products.length
      ? await searchProducts({ ...filters, match: "any", include: "all" })
      : [];
  // أقسام تطابق كلمة البحث، كاقتراحات سريعة.
  const words = searchWords(filters.q);
  const matchedCategories = words.length
    ? categories
        .filter((c) => words.some((w) => normalizeArabic(c.name).includes(w)))
        .slice(0, 6)
    : [];
  const countOf = (id: string): number =>
    (lists.categoryCounts[id] ?? 0) +
    categories
      .filter((c) => c.parentId === id)
      .reduce((sum, c) => sum + countOf(c.id), 0);
  const topCategories = categories
    .filter((c) => !c.parentId)
    .sort((a, b) => Number(countOf(b.id) > 0) - Number(countOf(a.id) > 0));
  // القسم المفتوح يُبحث في كل الأقسام؛ القوائم العامة تعرض الظاهر فقط.
  const currentCategory = allCategories.find((c) => c.id === filters.category);
  const branches = categories.filter((c) => c.parentId === filters.category);
  const parentCategory = allCategories.find(
    (c) => c.id === currentCategory?.parentId,
  );
  const href = (patch: Record<string, string>) => {
    const params = new URLSearchParams(
      Object.entries({
        by,
        q: filters.q,
        region: filters.region,
        city: filters.city,
        category: filters.category,
        producer: filters.producer,
        delivery: filters.delivery,
        status: val("status"),
        mine: scope.active.join(","),
        ...patch,
      }).filter(([key, value]) => value && !(key === "by" && value === "word")),
    );
    const query = params.toString();
    return query ? `/browse?${query}` : "/browse";
  };
  const familiesWithProducts = lists.families.filter((f) => f.available > 0);
  // عند فتح قسم أو أسرة تصبح الصفحة كلها لهما: العنوان والوصف والفروع والنتائج.
  const focus: "category" | "family" | null = currentCategory
    ? "category"
    : family
      ? "family"
      : null;
  const available = currentCategory ? countOf(currentCategory.id) : 0;
  return (
    <>
      {/* «اعرض لي» تحت حزام الرأس مباشرة، فوق عنوان الصفحة. */}
      {!filters.producer && (
        <MineBar
          scope={scope}
          path="/browse"
          query={{
            by: by === "word" ? "" : by,
            q: asked,
            category: filters.category,
            status: val("status"),
            delivery: filters.delivery,
            region: regionParam ?? "",
          }}
        />
      )}
      <div className="wrap page-space">
        {focus === "category" && currentCategory ? (
          <div className="page-intro section-intro">
            <p className="eyebrow">
              {parentCategory
                ? categoryLabel(parentCategory, allCategories)
                : txb("x.pages.browse.categoryEyebrow")}
            </p>
            <h1>{currentCategory.name}</h1>
            <PageShare page="browse" title={currentCategory.name} />
            <p>
              {available
                ? txb(
                    branches.length
                      ? "x.pages.browse.categoryCountWithBranches"
                      : "x.pages.browse.categoryCount",
                    { count: available },
                  )
                : txb("x.pages.browse.categoryEmpty")}
            </p>
            <div className="section-intro-links">
              {parentCategory && (
                <Link
                  className="text-link"
                  href={href({ category: parentCategory.id })}
                >
                  → {parentCategory.name}
                </Link>
              )}
              <Link
                className="text-link"
                href={href({ by: "category", category: "", q: "" })}
              >
                <T k="x.pages.browse.allCategoriesLink" />
              </Link>
            </div>
          </div>
        ) : focus === "family" && family ? (
          <div className="page-intro section-intro">
            <p className="eyebrow">
              <T
                k="x.pages.browse.familyEyebrow"
                vars={{ city: family.cityName }}
              />
            </p>
            <h1>{family.name}</h1>
            <PageShare page="browse" title={family.name} />
            <p>
              {filters.include
                ? txb("x.pages.browse.familyAllProducts")
                : txb("x.pages.browse.familyAvailableProducts")}
            </p>
            <div className="section-intro-links">
              <Link className="text-link" href={`/producers/${family.slug}`}>
                <T k="x.pages.browse.familyPageLink" />
              </Link>
              <Link
                className="text-link"
                href={href({ by: "family", producer: "", q: "" })}
              >
                <T k="x.pages.browse.allFamiliesLink" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="page-intro">
            <h1>{texts["browse.title"] || "طبخات اليوم"}</h1>
            <PageShare page="browse" />
            {texts["browse.subtitle"] && <p>{texts["browse.subtitle"]}</p>}
          </div>
        )}
        <AdSlot placement="browse_top" />
        {request && (
          <UnderstoodRequest
            intent={request}
            asked={asked}
            regions={regionsOf(knownCities)}
          />
        )}
        {/* النطاق: يُحدَّد تلقائيًا من موقع الزائر، ويُغيَّر من القائمة. */}
        {!filters.producer && (
          <div className="browse-scope">
            <span>
              <T k="p.browse.t1" />
            </span>
            <RegionPicker
              regions={regions}
              value={filters.region}
              path="/browse"
              query={{
                by: by === "word" ? "" : by,
                q: filters.q,
                category: filters.category,
                status: val("status"),
                delivery: filters.delivery,
                mine: scope.active.join(","),
              }}
            />
          </div>
        )}
        <details
          className="filter-wrap browse-search"
          // تبقى مفتوحة ما دام فيها فلتر، فلا تنطوي أثناء البحث الفوري (2026-12-23).
          open={
            Boolean(filters.q) ||
            [
              "region",
              "city",
              "category",
              "status",
              "delivery",
              "producer",
            ].some((k) => Boolean(val(k))) ||
            (by !== "word" && !focus)
          }
        >
          <summary>
            <span aria-hidden="true">🔍</span>{" "}
            <T k="x.pages.browse.searchSummary" />
          </summary>
          <LiveSearchForm
            className="filter-bar"
            action="/browse"
            autoComplete="off"
            role="search"
          >
            {by !== "word" && <input type="hidden" name="by" value={by} />}
            {by === "word" && !focus ? (
              <label className="search-query">
                <T k="x.pages.browse.queryLabel" />
                <input
                  type="search"
                  autoComplete="off"
                  name="q"
                  defaultValue={asked}
                  placeholder={txb("x.pages.browse.queryPlaceholder")}
                />
              </label>
            ) : (
              filters.q && <input type="hidden" name="q" value={filters.q} />
            )}
            <LocationFields
              key={`${filters.region}:${filters.city}`}
              cities={cities}
              defaultRegion={filters.region}
              defaultCity={filters.city}
            />
            <label>
              <span className="sr-only">
                <T k="p.browse.t2" />
              </span>
              <select name="producer" defaultValue={filters.producer}>
                <option value="">
                  {txb("x.pages.browse.allFamiliesOption")}
                </option>
                {lists.families.map((f) => (
                  <option key={f.slug} value={f.slug}>
                    {txb("x.pages.browse.familyOption", {
                      name: f.name,
                      count: f.available,
                    })}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">
                <T k="p.browse.t3" />
              </span>
              <select name="category" defaultValue={filters.category}>
                <option value="">
                  {txb("x.pages.browse.allCategoriesOption")}
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryLabel(c, categories)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">
                <T k="p.browse.t4" />
              </span>
              <select name="status" defaultValue={val("status")}>
                <option value="">
                  {txb(
                    by === "available"
                      ? "x.pages.browse.statusAvailable"
                      : "x.pages.browse.statusDefault",
                  )}
                </option>
                {by !== "available" && (
                  <option value="available">
                    {txb("x.pages.browse.statusAvailable")}
                  </option>
                )}
                <option value="preorder">
                  {productStatusLabels(texts).preorder}
                </option>
                <option value="all">
                  {txb("x.pages.browse.statusAll", {
                    status: productStatusLabels(texts).unavailable,
                  })}
                </option>
              </select>
            </label>
            <label>
              <span className="sr-only">
                <T k="p.browse.t5" />
              </span>
              <select name="delivery" defaultValue={filters.delivery}>
                <option value="">{txb("x.pages.browse.deliveryAll")}</option>
                <option value="true">
                  {txb("x.pages.browse.deliveryYes")}
                </option>
                <option value="pickup">
                  {txb("x.pages.browse.deliveryPickup")}
                </option>
              </select>
            </label>
          </LiveSearchForm>
          {!focus && (
            <nav
              className="search-modes"
              aria-label={txb("x.pages.browse.modesAria")}
            >
              {modes.map(([key, label]) => (
                <Link
                  key={key}
                  href={href({
                    by: key,
                    ...(key === "family" ? { category: "" } : {}),
                    ...(key === "category" ? { producer: "" } : {}),
                    ...(key === "available" ? { status: "" } : {}),
                  })}
                  aria-current={by === key ? "page" : undefined}
                >
                  {txb(label)}
                </Link>
              ))}
            </nav>
          )}
        </details>
        {currentCategory && (branches.length > 0 || parentCategory) && (
          <nav
            aria-label={txb("x.pages.browse.branchesAria")}
            className="category-branches"
          >
            <div>
              {parentCategory && (
                <Link href={href({ category: parentCategory.id })}>
                  <T
                    k="x.pages.browse.backToParent"
                    vars={{ name: parentCategory.name }}
                  />
                </Link>
              )}
              {branches.map((c) => (
                <Link key={c.id} href={href({ category: c.id })}>
                  {c.name}
                  {countOf(c.id) > 0 ? ` (${countOf(c.id)})` : ""}
                </Link>
              ))}
            </div>
          </nav>
        )}

        {!focus && matchedCategories.length > 0 && (
          <nav
            className="search-suggestions"
            aria-label={txb("x.pages.browse.suggestedAria")}
          >
            <span>
              <T k="p.browse.t7" />
            </span>
            {matchedCategories.map((c) => (
              <Link
                key={c.id}
                href={href({ by: "category", category: c.id, q: "" })}
              >
                {categoryLabel(c, categories)}
              </Link>
            ))}
          </nav>
        )}

        {filters.producer && focus !== "family" && (
          <div className="family-filter" role="status">
            <p>
              {family ? (
                <>
                  <T k="x.pages.browse.filterProductsOf" />{" "}
                  <strong>{family.name}</strong>
                  {filters.include
                    ? ""
                    : ` ${txb("x.pages.browse.filterAvailable")}`}
                </>
              ) : (
                txb("x.pages.browse.filterFamilyMissing")
              )}
            </p>
            <div>
              {family && (
                <Link className="text-link" href={`/producers/${family.slug}`}>
                  <T k="x.pages.browse.filterFamilyPage" />
                </Link>
              )}
              <Link className="text-link" href={href({ producer: "" })}>
                <T k="x.pages.browse.filterClearFamily" />
              </Link>
            </div>
          </div>
        )}

        {showFamilyDirectory && (
          <section aria-label={txb("x.pages.browse.familiesAria")}>
            <div className="results-heading">
              <h2>
                <T
                  k="x.pages.browse.familiesCount"
                  vars={{ count: familiesWithProducts.length }}
                />
              </h2>
            </div>
            {lists.families.length ? (
              <ul className="directory-list">
                {lists.families.map((f) => (
                  <li key={f.slug}>
                    <Link
                      href={href({ producer: f.slug })}
                      className={f.available ? undefined : "is-empty"}
                    >
                      <strong>{f.name}</strong>
                      <span>{f.cityName}</span>
                      <em>
                        {f.available
                          ? txb("x.pages.browse.familyAvailableCount", {
                              count: f.available,
                            })
                          : txb("x.pages.browse.noneAvailable")}
                      </em>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title={txb("x.pages.browse.familiesEmptyTitle")}
                text={txb("x.pages.browse.familiesEmptyText")}
              />
            )}
          </section>
        )}

        {showCategoryDirectory && (
          <section aria-label={txb("x.pages.browse.categoriesAria")}>
            <div className="results-heading">
              <h2>
                <T k="p.browse.t8" />
              </h2>
            </div>
            {topCategories.length === 0 && (
              <EmptyState
                title={txb("x.pages.browse.categoriesEmptyTitle")}
                text={txb("x.pages.browse.categoriesEmptyText")}
              />
            )}
            <ul className="directory-list">
              {topCategories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={href({ category: c.id })}
                    className={countOf(c.id) ? undefined : "is-empty"}
                  >
                    <strong>{c.name}</strong>
                    <span>
                      {categories
                        .filter((child) => child.parentId === c.id)
                        .map((child) => child.name)
                        .join(" · ")}
                    </span>
                    <em>
                      {countOf(c.id)
                        ? txb("x.pages.browse.categoryAvailableCount", {
                            count: countOf(c.id),
                          })
                        : txb("x.pages.browse.noneAvailable")}
                    </em>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {families.length > 0 && (
          <section
            className="search-families"
            aria-label={txb("x.pages.browse.matchedFamiliesAria")}
          >
            <div className="results-heading">
              <h2>
                <T
                  k="x.pages.browse.matchedFamiliesTitle"
                  vars={{ count: families.length }}
                />
              </h2>
            </div>
            <div className="producer-grid">
              {families.slice(0, 4).map((p) => (
                <div key={p.id} className="search-family">
                  <ProducerCard producer={p} />
                  <Link
                    className="text-link"
                    href={href({ by: "family", producer: p.slug, q: "" })}
                  >
                    <T k="x.pages.browse.matchedFamilyProducts" />
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}

        {listProducts && (
          <>
            <div className="results-heading">
              <h2>
                {products.length
                  ? `${total} ${txb(filters.include ? "x.pages.browse.resultsMatching" : "x.pages.browse.resultsAvailable")}${focus === "category" && currentCategory ? ` ${txb("x.pages.browse.resultsIn", { name: currentCategory.name })}` : ""}${scoped && regionName ? ` ${txb("x.pages.browse.resultsIn", { name: regionName })}` : ""}`
                  : widened.length
                    ? txb("x.pages.browse.resultsNear")
                    : scoped && regionName
                      ? txb("x.pages.browse.resultsNoneInRegion", {
                          region: regionName,
                        })
                      : txb("x.pages.browse.resultsTitle")}
              </h2>
              <Link
                href={
                  focus === "category" && currentCategory
                    ? `/browse?category=${encodeURIComponent(currentCategory.id)}`
                    : focus === "family" && family
                      ? `/browse?producer=${encodeURIComponent(family.slug)}`
                      : by === "word"
                        ? "/browse"
                        : `/browse?by=${by}`
                }
                className="text-link"
              >
                <T k="x.pages.browse.clearFilter" />
              </Link>
            </div>
            {products.length || widened.length ? (
              <div className="product-grid" data-results="products">
                {(products.length ? products : widened).map((p, i) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    labels={productStatusLabels(texts)}
                    priority={i < 3}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title={
                  scoped && regionName
                    ? txb("x.pages.browse.emptyTitleRegion", {
                        region: regionName,
                      })
                    : txb("x.pages.browse.emptyTitle")
                }
                text={
                  scoped
                    ? txb("x.pages.browse.emptyTextRegion")
                    : txb("x.pages.browse.emptyText")
                }
              />
            )}
            {products.length > 0 && pages > 1 && (
              <nav
                className="pager"
                aria-label={txb("x.pages.browse.pagerAria")}
              >
                {pageNo > 1 ? (
                  <Link
                    className="button secondary"
                    href={pageHref(pageNo - 1)}
                  >
                    <T k="p.browse.t9" />
                  </Link>
                ) : (
                  <span />
                )}
                <span className="pager-info">
                  <T k="x.pages.browse.pageOf" vars={{ page: pageNo, pages }} />
                </span>
                {pageNo < pages ? (
                  <Link
                    className="button secondary"
                    href={pageHref(pageNo + 1)}
                  >
                    <T k="p.browse.t10" />
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            )}
            {nationwide.length > 0 && (
              <section
                aria-label={txb("x.pages.browse.nationwideAria")}
                className="nationwide"
              >
                <div className="results-heading">
                  <h2>
                    <T
                      k="x.pages.browse.nationwideTitle"
                      vars={{ count: nationwide.length }}
                    />
                  </h2>
                </div>
                <div className="product-grid">
                  {nationwide.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      labels={productStatusLabels(texts)}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        <AdSlot placement="browse_bottom" />
      </div>
    </>
  );
}
