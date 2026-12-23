import { FamilyMenu } from "@/components/public/family-menu";
import { HomeIntro } from "@/components/public/home-intro";
import { RecipesAd } from "@/components/public/recipes-ad";
import { recipesTeaser } from "@/server/recipes";
import { pageTitle } from "@/app/page-title";
import { REGION_COOKIE } from "@/lib/region-cookie";
import { fillText } from "@/server/messages";
import { pickGateStyle } from "@/lib/gate-styles";
import { T } from "@/components/site-texts";
import { textOf } from "@/app/text-of";
import { productStatusLabels, siteTextDefaults } from "@/lib/site-texts";
import { pageMemberScope } from "@/server/page-member";
import { AdSlot } from "@/components/public/ad-slot";
import { FoodPhotos, PlatesProvider } from "@/components/public/food-photos";
import { SITE_PLATES, type Plate } from "@/lib/site-plates";
import type { SiteTextKey } from "@/lib/site-texts";
import { NajdiDoor } from "@/components/public/najdi-door";
import { getSiteTexts, visitorTemplate } from "@/server/settings";
import Link from "next/link";
import type { Metadata } from "next";
import { openGraph } from "@/lib/seo";
// الرئيسية: عنوان ووصف بكلمات البحث الأكثر طلبًا، ورابطها المعتمد.
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: { absolute: await pageTitle("x.misc.title.home") },
    alternates: { canonical: "/" },
    openGraph: openGraph({
      url: "/",
      title: await pageTitle("seo.home.shareTitle"),
      description: await pageTitle("seo.site.description"),
    }),
  };
}
import { cookies } from "next/headers";
import { TodayTable, regionsOf } from "@/components/public/today-table";
import { SiteSearch } from "@/components/public/site-search";
import { settingValues } from "@/server/admin-settings";
import {
  activeCityIds,
  getCities,
  latestProducts,
  publicCategories,
  todayProducts,
  regionalProducers,
  getProducerProducts,
} from "@/server/catalog";
import { ProductCard, ProducerCard } from "@/components/public/ui";
import { ForYou } from "@/components/public/for-you";
import { recentCertificates } from "@/server/certificates";
import { priceLabel } from "@/components/public/ui";
/** أسماء صور الموقع (حين لا منتجات بصور) من «نصوص الموقع»؛ الاسم في SITE_PLATES هو الأصلي. */
const SITE_PLATE_KEYS: Record<string, SiteTextKey> = {
  "site-rice-plate": "x.misc.plates.rice",
  "site-traditional-platter": "x.misc.plates.mutazeez",
  "site-clay-pot": "x.misc.plates.marqooq",
  "site-grain-plate": "x.misc.plates.jareesh",
  "site-fish-tray": "x.misc.plates.fish",
};
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  // المنطقة: المختارة في الرابط أو في هذه الزيارة، وإلا «كل المناطق» (قرار المالك 2026-11-26).
  const [cities, jar, active] = await Promise.all([
    getCities(),
    cookies(),
    activeCityIds(),
  ]);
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
  // الكلمة تحصر الأسر في الرئيسية مباشرة مع الكتابة (طلب المالك 2026-12-23: «عدسة البحث تُحذف، وإذا كتب يفلتر مباشرة»).
  const word = typeof raw.q === "string" ? raw.q.trim().slice(0, 120) : "";
  const [
    settings,
    template,
    texts,
    categories,
    producers,
    certificates,
    today,
    latest,
    recipes,
  ] = await Promise.all([
    // إخفاء أقسام أعلى الرئيسية وإظهارها من الإدارة (طلب المالك 2026-12-12).
    settingValues(),
    visitorTemplate(),
    getSiteTexts(),
    // لا يظهر القسم إلا إن كان فيه منتج قابل للطلب في نطاق الزائر.
    publicCategories(region),
    // الأسر: أسر المنطقة ثم من يشحن لكل المناطق.
    regionalProducers({
      region,
      city,
      category: askedCategory,
      q: word,
      mine,
    }),
    recentCertificates(),
    todayProducts({ region, mine }),
    latestProducts(9),
    recipesTeaser().catch(() => ({ count: 0, titles: [] as string[] })),
  ]);
  // صحون أعلى الرئيسية: آخر ١٢ منتجًا لها صور، وصور الموقع تكمّلها إن قلّت (قرار المالك 2026-11-26).
  const plates: Plate[] = [
    ...latest.map((p) => ({
      id: p.id,
      name: p.name,
      image: p.imageUrl ?? "",
      href: `/products/${p.id}`,
      family: p.producerName,
      price: priceLabel(p.price, {
        ask: textOf(texts)("x.widgets.ui.askPrice"),
        sar: textOf(texts)("x.widgets.ui.priceSar"),
      }),
      orders: p.orderCount ?? 0,
    })),
  ];
  // صور الموقع لا تُخلط بالمنتجات الحقيقية (قرار المالك 2026-11-27): تظهر وحدها فقط إن لم يكن
  // في الموقع منتج له صورة، فلا يبقى القوس فارغًا.
  if (!plates.length)
    plates.push(
      ...SITE_PLATES.map((plate) => {
        const key = SITE_PLATE_KEYS[plate.id];
        return key ? { ...plate, name: textOf(texts)(key) } : plate;
      }),
    );
  // الأسر المنتجة هي الأساس (طلب المالك 2026-12-13): مربعات أكثر (العدد من الإدارة)، وتحتها قائمة.
  // أسر الاختيار أولًا، ثم من يشحن لكل المملكة من خارجه في مجموعة مستقلة بعنوانها، فلا تبدو
  // أسرة الرس كأنها في عسير (ملاحظة المالك 2026-12-13).
  const allProducers = [...producers.local, ...producers.nationwide];
  // المنتجات مخفية في الرئيسية، وتظهر منتجات الأسرة حين تُختار من قائمتها (طلب المالك 2026-12-13).
  const chosen =
    typeof raw.family === "string"
      ? allProducers.find((p) => p.slug === raw.family)
      : undefined;
  const chosenProducts = chosen ? await getProducerProducts(chosen.id) : [];
  // نص الرابط فارغ = أخفاه المالك من «نصوص الموقع».
  const allFamiliesLink = (
    texts["p.home.t3"] ?? siteTextDefaults["p.home.t3"]
  ).trim();
  const cardLimit = settings["home.familyCards"];
  const localCards = producers.local.slice(0, cardLimit);
  const shippingCards = producers.nationwide.slice(
    0,
    Math.max(0, cardLimit - localCards.length),
  );
  const filtered = Boolean(region || city || askedCategory);
  // قالب «البوابة والمائدة» (طلب المالك 2026-12-23): الشكل القديم يختاره العضو والأسرة، ولو أخفته الإدارة.
  const oldLook = template === "gate";
  const showGate = oldLook || settings["home.gate"];
  const showTable = oldLook || settings["home.table"];
  const showAvailability = oldLook || settings["home.availability"];
  // «مقدمة الرئيسية»: أكثر ثلاث مدن أسرًا معروضة الآن (2026-12-23).
  const cityCount = new Map<string, number>();
  for (const p of allProducers)
    if (p.cityName)
      cityCount.set(p.cityName, (cityCount.get(p.cityName) ?? 0) + 1);
  const introCities = [...cityCount]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);
  return (
    <>
      <PlatesProvider plates={plates}>
        {/* ترتيب الرئيسية (طلب المالك 2026-11-28): البوابة، ثم مائدة اليوم، ثم «اعرض لي» و«وش تطلب»
            و«منطقتي»، ثم الأسر المنتجة، ثم الأقسام، ثم المنتجات. */}
        {/* عنوان الصفحة لقارئات الشاشة ومحركات البحث فقط؛ يبقى ولو أُخفيت البوابة. */}
        <h1 className="sr-only">
          <T k="p.home.t1" />
        </h1>
        {/* قالب «الحديث» (2026-12-23): «مقدمة الرئيسية» أعلى الصفحة؛ القالبان الآخران كما هما. */}
        {template === "modern" && (
          <HomeIntro
            texts={texts}
            cities={introCities}
            dishes={latest
              .filter((p) => p.imageUrl)
              .map((p) => ({
                id: p.id,
                name: p.name,
                image: p.imageUrl ?? "",
                family: p.producerName,
              }))}
          />
        )}
        {(showGate || showAvailability) && (
          <section className="hero hero-gate wrap">
            {showGate && (
              <div className="hero-visual">
                {template === "najdi" ? (
                  <NajdiDoor />
                ) : (
                  <FoodPhotos gate={gate} />
                )}
              </div>
            )}
            {/* الجوال (النموذج 1 الذي اختاره المالك): تحت الصورة «متوفر الآن» و«اطلب الآن» متجاورتان. */}
            {showAvailability && (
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
      {showTable && (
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
      <section
        className="home-find wrap"
        aria-label={textOf(texts)("x.pages.home.searchAria")}
      >
        <SiteSearch
          regions={regions}
          cities={cities}
          categories={categories}
          value={{ q: word, region, city, category: askedCategory }}
          tableRegion
          active={active}
        />
      </section>
      {certificates.length > 0 && texts["certificate.announce"] && (
        <section
          className="wrap certificate-news"
          aria-label={textOf(texts)("x.pages.home.certificatesAria")}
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
          {/* بلا عنوان ظاهر (طلب المالك 2026-12-17)؛ يبقى لقارئ الشاشة. */}
          <h2 id="home-producers-title" className="sr-only">
            <T k="p.home.t2" />
          </h2>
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
          {/* «كل الأسر المنتجة» بجوار القائمة المنسدلة في السطر نفسه (طلب المالك 2026-12-17).
              القائمة مخفية افتراضيًا، والرابط لا يُرسم إن أُخفي نصه، فلا يبقى مربع فارغ (2026-12-18). */}
          {((settings["home.familyMenu"] && allProducers.length > 0) ||
            allFamiliesLink) && (
            <div className="family-menu-row">
              {settings["home.familyMenu"] && allProducers.length > 0 && (
                <FamilyMenu families={allProducers} selected={chosen?.slug} />
              )}
              {allFamiliesLink && (
                <Link className="family-all-link" href="/producers">
                  {allFamiliesLink}
                </Link>
              )}
            </div>
          )}
          {settings["home.recipesAd"] && (
            <RecipesAd
              title={textOf(texts)("recipes.title")}
              titles={recipes.titles}
              count={recipes.count}
            />
          )}
          {chosen && (
            <div className="family-picked" id="family-products">
              <div className="section-heading">
                <h3>
                  {fillText(texts["home.familyList.products"], {
                    name: chosen.name,
                  })}
                </h3>
                <Link className="text-link" href={`/producers/${chosen.slug}`}>
                  <T k="home.familyList.page" />
                </Link>
              </div>
              {chosenProducts.length ? (
                <div className="product-grid">
                  {chosenProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      labels={productStatusLabels(texts)}
                    />
                  ))}
                </div>
              ) : (
                <p className="family-empty">
                  <T k="home.familyList.noProducts" />
                </p>
              )}
            </div>
          )}
        </section>
      )}
      {/* مربعات الأقسام مخفية (طلب المالك 2026-12-13): القسم يُختار من القائمة بجانب المدينة. */}
      <section
        className="availability-section wrap"
        aria-label={textOf(texts)("x.pages.home.availabilityAria")}
      >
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
      {settings["home.forYou"] && (
        <ForYou
          region={region}
          labels={productStatusLabels(texts)}
          exclude={chosenProducts.map((p) => p.id)}
        />
      )}
      <AdSlot placement="home_bottom" className="wrap" />
    </>
  );
}
