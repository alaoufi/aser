import { siteDate } from "@/lib/site-dates";
import { REGION_COOKIE } from "@/lib/region-cookie";
import { fillText } from "@/server/messages";
import { pickGateStyle } from "@/lib/gate-styles";
import { T } from "@/components/site-texts";
import { productStatusLabels } from "@/lib/site-texts";
import { pageMemberScope } from "@/server/page-member";
import { AdSlot } from "@/components/public/ad-slot";
import { identityProps } from "@/lib/brand";
import { FoodPhotos, PlatesProvider } from "@/components/public/food-photos";
import { SITE_PLATES, type Plate } from "@/lib/site-plates";
import { NajdiDoor } from "@/components/public/najdi-door";
import { getSiteTexts, visitorTemplate } from "@/server/settings";
import Link from "next/link";
import type { Metadata } from "next";
import { SITE_DESCRIPTION, openGraph } from "@/lib/seo";
// الرئيسية: عنوان ووصف بكلمات البحث الأكثر طلبًا، ورابطها المعتمد.
export const metadata: Metadata = {
  title: {
    absolute: "أكلات جدتنا | أكلات شعبية وطبخ بيت من الأسر المنتجة السعودية",
  },
  alternates: { canonical: "/" },
  openGraph: openGraph({
    url: "/",
    title: "أكلات جدتنا | أكلات شعبية وطبخ بيت من الأسر المنتجة",
    description: SITE_DESCRIPTION,
  }),
};
import { cookies } from "next/headers";
import { TodayTable, regionsOf } from "@/components/public/today-table";
import { SiteSearch } from "@/components/public/site-search";
import { settingValues } from "@/server/admin-settings";
import {
  getCities,
  latestProducts,
  publicCategories,
  regionalProducts,
  todayProducts,
  regionalProducers,
  producerProductNames,
} from "@/server/catalog";
import { ProductCard, ProducerCard } from "@/components/public/ui";
import { ForYou } from "@/components/public/for-you";
import { recentCertificates } from "@/server/certificates";
import { priceLabel } from "@/components/public/ui";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  // المنطقة: المختارة في الرابط أو في هذه الزيارة، وإلا «كل المناطق» (قرار المالك 2026-11-26).
  const [cities, jar] = await Promise.all([getCities(), cookies()]);
  const regions = regionsOf(cities);
  const asked = typeof raw.region === "string" ? raw.region : undefined;
  // «البوابة»: حركة مختلفة بين الصحون مع كل تحديث (طلب المالك 2026-11-28)، و?gate= للمعاينة.
  const gate = pickGateStyle(typeof raw.gate === "string" ? raw.gate : null);
  const saved = jar.get(REGION_COOKIE)?.value ?? "";
  const region =
    [asked ?? saved].find((r) => r && regions.some((x) => x.id === r)) ?? "";
  // فلاتر الرئيسية (طلب المالك 2026-12-13: «تأكد من دقة الفلاتر»): المدينة والقسم يحصران الأسر.
  // المدينة تُقبل فقط إن كانت في المنطقة المختارة.
  const city =
    typeof raw.city === "string" &&
    cities.some((c) => c.id === raw.city && (!region || c.regionId === region))
      ? raw.city
      : "";
  // «اعرض لي» مخفية في الرئيسية (طلب المالك 2026-11-29)، فلا تُطبَّق خياراتها هنا من رابط قديم.
  const scope = await pageMemberScope(undefined);
  // القسم يُتحقق منه بعد جلب الأقسام؛ القيمة غير المعروفة لا تُرجع شيئًا، فتُفرغ.
  const askedCategory =
    typeof raw.category === "string" && /^[\w-]{1,40}$/.test(raw.category)
      ? raw.category
      : "";
  const mine = scope.filters;
  const [
    settings,
    template,
    texts,
    categories,
    products,
    producers,
    certificates,
    today,
    latest,
  ] = await Promise.all([
    // إخفاء أقسام أعلى الرئيسية وإظهارها من الإدارة (طلب المالك 2026-12-12).
    settingValues(),
    visitorTemplate(),
    getSiteTexts(),
    // لا يظهر القسم إلا إن كان فيه منتج قابل للطلب في نطاق الزائر.
    publicCategories(region),
    // منتجات المنطقة ثم ما يُشحن لكل المناطق، ثم الأسر بنفس الترتيب.
    regionalProducts({ region, mine }, 4),
    regionalProducers({ region, city, category: askedCategory, mine }),
    recentCertificates(),
    todayProducts({ region, mine }),
    latestProducts(9),
  ]);
  // صحون أعلى الرئيسية: آخر ١٢ منتجًا لها صور، وصور الموقع تكمّلها إن قلّت (قرار المالك 2026-11-26).
  const plates: Plate[] = [
    ...latest.map((p) => ({
      id: p.id,
      name: p.name,
      image: p.imageUrl ?? "",
      href: `/products/${p.id}`,
      family: p.producerName,
      price: priceLabel(p.price),
      orders: p.orderCount ?? 0,
    })),
  ];
  // صور الموقع لا تُخلط بالمنتجات الحقيقية (قرار المالك 2026-11-27): تظهر وحدها فقط إن لم يكن
  // في الموقع منتج له صورة، فلا يبقى القوس فارغًا.
  if (!plates.length) plates.push(...SITE_PLATES);
  const homeProducts = [...products.local, ...products.nationwide].slice(0, 4);
  // الأسر المنتجة هي الأساس (طلب المالك 2026-12-13): مربعات أكثر (العدد من الإدارة)، وتحتها قائمة.
  // أسر الاختيار أولًا، ثم من يشحن لكل المملكة من خارجه في مجموعة مستقلة بعنوانها، فلا تبدو
  // أسرة الرس كأنها في عسير (ملاحظة المالك 2026-12-13).
  const allProducers = [...producers.local, ...producers.nationwide];
  const cardLimit = settings["home.familyCards"];
  const localCards = producers.local.slice(0, cardLimit);
  const shippingCards = producers.nationwide.slice(
    0,
    Math.max(0, cardLimit - localCards.length),
  );
  const filtered = Boolean(region || city || askedCategory);
  const nationwideIds = new Set(producers.nationwide.map((p) => p.id));
  const familyProducts = settings["home.familyList"]
    ? await producerProductNames(allProducers.map((p) => p.id))
    : {};
  return (
    <>
      <PlatesProvider plates={plates}>
        {/* ترتيب الرئيسية (طلب المالك 2026-11-28): البوابة، ثم مائدة اليوم، ثم «اعرض لي» و«وش تطلب»
            و«منطقتي»، ثم الأسر المنتجة، ثم الأقسام، ثم المنتجات. */}
        {/* عنوان الصفحة لقارئات الشاشة ومحركات البحث فقط؛ يبقى ولو أُخفيت البوابة. */}
        <h1 className="sr-only">
          <T k="p.home.t1" />
        </h1>
        {(settings["home.gate"] || settings["home.availability"]) && (
          <section className="hero hero-gate wrap">
            {settings["home.gate"] && (
              <div className="hero-visual">
                {template === "najdi" ? (
                  <NajdiDoor />
                ) : (
                  <FoodPhotos gate={gate} />
                )}
              </div>
            )}
            {/* الجوال (النموذج 1 الذي اختاره المالك): تحت الصورة «متوفر الآن» و«اطلب الآن» متجاورتان. */}
            {settings["home.availability"] && (
              <div className="hero-side">
                <Link href="/browse?status=available" className="hero-chip">
                  <span className="hero-chip-icon" aria-hidden="true">
                    <span className="status-dot" />
                  </span>
                  <span className="hero-chip-text">
                    <strong>{texts["avail.now"] || "متوفر الآن"}</strong>
                    {texts["avail.nowHint"] && (
                      <small>{texts["avail.nowHint"]}</small>
                    )}
                  </span>
                </Link>
                <Link href="/browse?status=preorder" className="hero-chip warm">
                  <span className="hero-chip-icon" aria-hidden="true">
                    ◷
                  </span>
                  <span className="hero-chip-text">
                    <strong>{texts["avail.order"] || "اطلب الآن"}</strong>
                    {texts["avail.orderHint"] && (
                      <small>{texts["avail.orderHint"]}</small>
                    )}
                  </span>
                </Link>
              </div>
            )}
          </section>
        )}
      </PlatesProvider>
      <AdSlot placement="home_top" className="wrap" />
      {settings["home.table"] && (
        <TodayTable
          products={today}
          regions={regions}
          region={region}
          capacity={18}
          path="/"
          picker={false}
          texts={texts}
        />
      )}
      {/* البحث العام (طلب المالك 2026-12-12) بدل «وش تطلب اليوم»: الكلمة، ثم المنطقة والمدينة والقسم.
          المنطقة هنا هي منطقة المائدة أيضًا. */}
      <section className="home-find wrap" aria-label="البحث">
        <SiteSearch
          regions={regions}
          cities={cities}
          categories={categories}
          value={{ region, city, category: askedCategory }}
          tableRegion
        />
      </section>
      {certificates.length > 0 && texts["certificate.announce"] && (
        <section
          className="wrap certificate-news"
          aria-label="أسر حصلت على شهادة تميّز"
        >
          {certificates.map((c) => (
            <p key={c.id}>
              <span className="certificate-news-icon" aria-hidden="true">
                ★
              </span>
              <span>
                {texts["certificate.announce"].replace("{name}", c.familyName)}
              </span>
              <Link href={`/certificates/${c.id}`}>
                {texts["certificate.announceLink"] || "عرض الشهادة"}{" "}
                <span aria-hidden="true">←</span>
              </Link>
            </p>
          ))}
        </section>
      )}
      {(allProducers.length > 0 || filtered) && (
        <section
          className="section wrap home-producers"
          aria-labelledby="home-producers-title"
        >
          {/* عنوان في الفراغ بين أزرار التوفر وبطاقات الأسر: أسر المنطقة أولًا ثم من يشحن للمملكة. */}
          <div className="section-heading">
            <h2 id="home-producers-title">
              <T k="p.home.t2" />
            </h2>
            <Link className="text-link" href="/producers">
              <T k="p.home.t3" />
            </Link>
          </div>
          {localCards.length > 0 ? (
            <div className="producer-grid compact family-local">
              {localCards.map((p) => (
                <ProducerCard key={p.id} producer={p} />
              ))}
            </div>
          ) : (
            filtered && (
              <p className="family-empty">
                <T k="home.families.none" />
              </p>
            )
          )}
          {shippingCards.length > 0 && (
            <>
              {filtered && (
                <h3 className="family-shipping-title">
                  <T k="home.families.shipping" />
                </h3>
              )}
              <div className="producer-grid compact family-shipping">
                {shippingCards.map((p) => (
                  <ProducerCard key={p.id} producer={p} />
                ))}
              </div>
            </>
          )}
          {settings["home.familyList"] && allProducers.length > 0 && (
            <div className="family-list">
              <h3 id="home-family-list">
                <T k="home.familyList.title" />
              </h3>
              <table aria-labelledby="home-family-list">
                <thead>
                  <tr>
                    <th scope="col">
                      <T k="home.familyList.name" />
                    </th>
                    <th scope="col">
                      <T k="home.familyList.products" />
                    </th>
                    <th scope="col">
                      <T k="home.familyList.region" />
                    </th>
                    <th scope="col">
                      <T k="home.familyList.city" />
                    </th>
                    <th scope="col">
                      <T k="home.familyList.joined" />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allProducers.map((p) => {
                    const names = familyProducts[p.id] ?? [];
                    const more =
                      (p.productCount ?? names.length) - names.length;
                    return (
                      <tr key={p.id}>
                        <th scope="row">
                          <Link href={`/producers/${p.slug}`}>{p.name}</Link>
                          {filtered && nationwideIds.has(p.id) && (
                            <small className="family-ships">
                              <T k="home.families.shipsBadge" />
                            </small>
                          )}
                        </th>
                        <td>
                          {names.join("، ") || "—"}
                          {more > 0 && (
                            <small>
                              {" "}
                              {fillText(texts["home.familyList.more"], {
                                n: more,
                              })}
                            </small>
                          )}
                        </td>
                        <td>{p.regionName || "—"}</td>
                        <td>{p.cityName || "—"}</td>
                        <td>{siteDate(p.createdAt) || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {/* مربعات الأقسام مخفية (طلب المالك 2026-12-13): القسم يُختار من القائمة بجانب المدينة. */}
      <section className="availability-section wrap" aria-label="التوفر">
        <Link href="/browse?status=available" className="availability-card">
          <span className="status-dot" />
          <h3>{texts["avail.now"] || "متوفر الآن"}</h3>
        </Link>
        <Link href="/browse?status=preorder" className="availability-card warm">
          <span aria-hidden="true">◷</span>
          <h3>{texts["avail.order"] || "اطلب الآن"}</h3>
        </Link>
      </section>
      {/* مقترح لك: للعضو المسجّل، حسب ذوقه (يُحمَّل بعد الصفحة ولا يؤخرها). */}
      <AdSlot placement="home_middle" className="wrap" />
      <ForYou
        region={region}
        labels={productStatusLabels(texts)}
        exclude={homeProducts.map((p) => p.id)}
      />
      {homeProducts.length > 0 && (
        <section className="section wrap" aria-label="جديد المائدة">
          <div className="product-grid">
            {homeProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                labels={productStatusLabels(texts)}
              />
            ))}
          </div>
        </section>
      )}
      <AdSlot placement="home_bottom" className="wrap" />
    </>
  );
}
