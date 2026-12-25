import { siteDate } from "@/lib/site-dates";
import { pageTitle } from "@/app/page-title";
import { cache } from "react";
import { T } from "@/components/site-texts";
import { textOf } from "@/app/text-of";
import { LicenseBadge } from "@/components/public/license-badge";
import { productStatusLabels } from "@/lib/site-texts";
import { AdSlot } from "@/components/public/ad-slot";
import { identityProps } from "@/lib/brand";
import { ReportButton } from "@/components/public/report-button";
import { getPublicCoverage } from "@/server/coverage";
import { FamilySocial } from "@/components/public/family-social";
import { InterestButton } from "@/components/public/interest-button";
import { ShareButton } from "@/components/public/share-button";
import { FamilyViews, ProductViewBadge } from "@/components/public/visit-stats";
import { ChatButton } from "@/components/forms/chat";
import { DirectoryButton } from "@/components/forms/directory";
import { MemberNo } from "@/components/forms/session";
import { LocationLink } from "@/components/forms/location-share";
import { LocationCheck } from "@/components/maps/location-check";
import { RatingBox } from "@/components/forms/rating-box";
import { getSiteTexts } from "@/server/settings";
import { getFamilyTable } from "@/server/family-table";
import { FamilyTable } from "@/components/public/family-table";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  countProducerProducts,
  getProducer,
  getProducerProducts,
} from "@/server/catalog";
import {
  ProductCard,
  EmptyState,
  phoneNumber,
  safeUrl,
  safeMediaUrl,
  PriceText,
} from "@/components/public/ui";
import { JsonLd } from "@/components/public/json-ld";
import { shortLink } from "@/server/share";
import { SITE_URL, absoluteUrl, excerpt, openGraph } from "@/lib/seo";
export const dynamic = "force-dynamic";
/** استعلام واحد للبيانات الوصفية والصفحة في الطلب نفسه. */
const getProducerOnce = cache(getProducer);
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const p = await getProducerOnce((await params).slug);
  if (!p)
    return {
      title: await pageTitle("x.misc.title.familyMissing"),
      robots: { index: false },
    };
  const title = await pageTitle("seo.family.share", {
    name: p.name,
    city: p.cityName,
  });
  const part = async (
    on: unknown,
    key: Parameters<typeof pageTitle>[0],
    vars?: Record<string, string>,
  ) => (on ? " " + (await pageTitle(key, vars)) : "");
  const description = excerpt(
    `${await pageTitle("seo.family.description", {
      name: p.name,
      city: p.cityName,
      district: await part(p.neighborhood, "seo.family.district", {
        name: p.neighborhood ?? "",
      }),
      region: p.regionName ?? "",
      ways:
        (await part(p.delivery, "seo.family.delivery")) +
        (await part(p.pickup, "seo.family.pickup")),
    })} ${p.description}`,
  );
  const image = p.logoUrl && safeMediaUrl(p.logoUrl);
  return {
    title: await pageTitle("x.misc.title.family", {
      name: p.name,
      city: p.cityName,
    }),
    description,
    alternates: { canonical: `/producers/${p.slug}` },
    openGraph: openGraph({
      title,
      description,
      url: `/producers/${p.slug}`,
      ...(image ? { images: [{ url: image, alt: p.name }] } : {}),
    }),
  };
}
export default async function ProducerDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const p = await getProducerOnce((await params).slug);
  if (!p) notFound();
  const [products, shown, texts, share, table, coverage] = await Promise.all([
    getProducerProducts(p.id),
    countProducerProducts(p.id),
    getSiteTexts(),
    shortLink("family", p.id),
    getFamilyTable(p.id),
    p.delivery ? getPublicCoverage(p.id) : [],
  ]);
  const txb = textOf(texts);
  // مائدة الأسرة: المتوفر أولًا ثم الطلب المسبق ثم غير المتوفر.
  const order = { available: 0, preorder: 1, unavailable: 2 } as const;
  const onTable = [...products].sort(
    (a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3),
  );
  const phone = p.phone ? phoneNumber(p.phone) : null;
  const whatsapp = p.whatsapp ? phoneNumber(p.whatsapp) : null;
  const logo = p.logoUrl && safeMediaUrl(p.logoUrl);
  return (
    <FamilyViews id={p.id}>
      <div className="wrap page-space">
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "FoodEstablishment",
            "@id": absoluteUrl(`/producers/${p.slug}#family`),
            name: p.name,
            description: excerpt(p.description, 500) || undefined,
            url: absoluteUrl(`/producers/${p.slug}`),
            ...(logo
              ? { image: absoluteUrl(logo), logo: absoluteUrl(logo) }
              : {}),
            servesCuisine: ["أكلات شعبية سعودية", "طبخ بيت"],
            address: {
              "@type": "PostalAddress",
              addressLocality: p.cityName,
              addressRegion: p.regionName,
              addressCountry: "SA",
            },
            ...(p.phone ? { telephone: p.phone } : {}),
            ...(p.ratingAverage && p.ratingCount
              ? {
                  aggregateRating: {
                    "@type": "AggregateRating",
                    ratingValue: p.ratingAverage,
                    ratingCount: p.ratingCount,
                    bestRating: 5,
                    worstRating: 1,
                  },
                }
              : {}),
            ...(products.length
              ? {
                  hasMenu: {
                    "@type": "Menu",
                    hasMenuItem: products.slice(0, 30).map((x) => ({
                      "@type": "MenuItem",
                      name: x.name,
                      url: absoluteUrl(`/products/${x.id}`),
                      ...(x.price !== null
                        ? {
                            offers: {
                              "@type": "Offer",
                              price: x.price,
                              priceCurrency: "SAR",
                            },
                          }
                        : {}),
                    })),
                  },
                }
              : {}),
            isPartOf: { "@id": SITE_URL + "/#website" },
          }}
        />
        <div className="page-top">
          <Link href="/producers" className="text-link">
            <T k="p.family.t1" />
          </Link>
          <ShareButton
            title={p.name}
            url={share}
            text={(
              texts["share.familyText"] ||
              "منتجات {name} في أكلات جدتنا — أكل بيت من {city}"
            )
              .replace("{name}", p.name)
              .replace("{city}", p.cityName)}
            image={logo || null}
          />
        </div>
        <section
          className={`profile-header ${identityProps(p.id, p.brand).className}`}
          style={identityProps(p.id, p.brand).style}
        >
          <div className="profile-symbol" aria-hidden="true">
            ⌂
          </div>
          <div>
            <p className="eyebrow">
              {p.regionName} · {p.cityName}
            </p>
            <MemberNo no={p.memberNo} />
            <h1>
              {p.name}
              {p.adminVerified && texts["family.verifiedBadge"] && (
                <span className="producer-verified-badge">
                  {texts["family.verifiedBadge"]} ✓
                </span>
              )}
              <LicenseBadge license={p.license} />
            </h1>
            {/* المتابعة والإعجاب، وإحصائية الأسرة مجتمعة (طلب المالك 2026-12-17). */}
            <FamilySocial
              producerId={p.id}
              products={shown}
              orders={p.orderCount ?? 0}
              joined={p.createdAt ? siteDate(p.createdAt) : undefined}
            />
            <InterestButton producerId={p.id} />
            {/* معنى «مرخّصة» وحدوده، وإرشاد قبل التحويل (مراجعة 2026-12-25). */}
            {p.license === "valid" && texts["p.family.licenseNote"] && (
              <p className="license-note">{texts["p.family.licenseNote"]}</p>
            )}
            {p.notCookingToday && (
              <p role="status" className="muted">
                <T k="p.family.t2" />
              </p>
            )}
            {p.certificateId && (
              <Link
                className="badge inline distinguished-badge"
                href={`/certificates/${p.certificateId}`}
              >
                <span aria-hidden="true">★</span>{" "}
                {texts["certificate.badge"] || "أسرة مميزة"}
              </Link>
            )}
            <p className="profile-description">{p.description}</p>
          </div>
        </section>
        {/* مائدة الأسرة (طلب المالك 2026-11-27): بارزة بعد بطاقة الأسرة مباشرة، ورابطها #family-table
            من صفحة كل منتج للأسرة. */}
        <section
          id="family-table"
          className="family-table-section is-featured"
          aria-labelledby="family-table-title"
        >
          {texts["ftable.title"] && (
            <h2 id="family-table-title">
              {texts["ftable.title"].replace("{name}", p.name)}
            </h2>
          )}
          <FamilyTable
            design={table.design}
            dishes={onTable}
            welcome={table.welcome || texts["ftable.welcome"]}
            empty={texts["ftable.empty"]}
            label={texts["ftable.title"].replace("{name}", p.name) || p.name}
          />
          {products.length > 0 && texts["ftable.more"] && (
            <a className="text-link" href="#family-products">
              {texts["ftable.more"]}
            </a>
          )}
        </section>
        <AdSlot placement="producer_page" />
        <div className="detail-grid">
          <section id="family-products">
            <h2>
              <T k="p.family.t3" />
            </h2>
            {products.length ? (
              <div className="product-grid two">
                {products.map((item) => (
                  <ProductCard
                    key={item.id}
                    product={item}
                    labels={productStatusLabels(texts)}
                    extra={<ProductViewBadge id={item.id} />}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                title={txb("x.pages.family.emptyTitle")}
                text={txb("x.pages.family.emptyText")}
              />
            )}
          </section>
          <aside className="info-panel">
            <h2>
              <T k="p.family.t4" />
            </h2>
            <p>
              <T k="p.family.t5" />
            </p>
            <RatingBox
              kind="family"
              target={p.id}
              title={texts["rating.family"] || "تقييم الأسرة المنتجة"}
              prompt={texts["rating.prompt"] || "رأيك مهم؟"}
            />
            <div className="contact-actions">
              <ChatButton producerSlug={p.slug} />
              <DirectoryButton target={{ producer: p.slug }} />
              {phone && (
                <a href={`tel:+${phone}`} className="button">
                  <T k="x.pages.contact.call" />
                </a>
              )}
              {whatsapp && (
                <a
                  href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`${texts["wa.family"] || "السلام عليكم، لدي استفسار"}\n${share || SITE_URL}`)}`}
                  className="button secondary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <T k="x.pages.contact.whatsapp" />
                </a>
              )}
            </div>
            <hr />
            <h3>
              <T k="p.family.t6" />
            </h3>
            {/* لا تُعرض «التوصيل غير متاح» (قرار المالك 2026-11-27): كانت تظهر لكل أسرة لم تختر بعد،
                فيظهر التوصيل حين تختاره الأسرة من «هوية الأسرة ← الموقع ← طرق التسليم». */}
            {p.delivery && (
              <p>
                <T k="x.pages.family.deliveryAvailable" />
              </p>
            )}
            {p.pickup && (
              <p>
                <T k="x.pages.family.pickupAvailable" />
              </p>
            )}
            {p.delivery && Boolean(coverage.length) && (
              <ul>
                {coverage.map((area) => (
                  <li key={area.nodeId}>
                    {area.label} —{" "}
                    {area.fee === null ? (
                      txb("x.pages.family.feeByAgreement")
                    ) : area.fee === 0 ? (
                      txb("x.pages.family.feeFree")
                    ) : (
                      <PriceText price={area.fee} />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {p.delivery && <LocationCheck producerSlug={p.slug} />}
            {p.publicLocation ? (
              <LocationLink
                label={txb("x.pages.family.locationLabel")}
                location={p.publicLocation}
              />
            ) : (
              <p className="muted">
                <T k="p.family.t7" />
              </p>
            )}
            {p.businessHours && (
              <>
                <h3>
                  <T k="p.family.t8" />
                </h3>
                <p className="pre-line">{p.businessHours}</p>
              </>
            )}
            {p.socialLinks.length > 0 && (
              <>
                <h3>
                  <T k="p.family.t9" />
                </h3>
                <div className="social-links">
                  {p.socialLinks.map((s, i) => {
                    const url = safeUrl(s.url);
                    return url ? (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {s.platform} ↗
                      </a>
                    ) : null;
                  })}
                </div>
              </>
            )}
            {p.website && safeUrl(p.website) && (
              <p>
                <a
                  className="text-link"
                  href={safeUrl(p.website)!}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <T k="p.family.t10" />
                </a>
              </p>
            )}
            <small>
              <T k="p.family.t11" />
            </small>
            <ReportButton producerId={p.id} />
          </aside>
        </div>
      </div>
    </FamilyViews>
  );
}
