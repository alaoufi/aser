import { siteDateTime } from "@/lib/site-dates";
import { pageTitle } from "@/app/page-title";
import { cache } from "react";
import { T } from "@/components/site-texts";
import { textOf } from "@/app/text-of";
import { productStatusLabels } from "@/lib/site-texts";
import { AdSlot } from "@/components/public/ad-slot";
import { ReportButton } from "@/components/public/report-button";
import { OrderRequestForm } from "@/components/forms/order-request/order-request-form";
import { ChatButton } from "@/components/forms/chat";
import { ProductLike } from "@/components/public/family-social";
import { priceQuestion } from "@/components/forms/order-request/order-logic";
import { LocationCheck } from "@/components/maps/location-check";
import { getSiteTexts } from "@/server/settings";
import { RatingBox } from "@/components/forms/rating-box";
import { notFound } from "next/navigation";
import Link from "next/link";
import { FamilyTableLink } from "@/components/public/family-table-link";
import { getProducer, getProducerProducts, getProduct } from "@/server/catalog";
import { coverageNames, deliveryCoverage } from "@/server/delivery-coverage";
import {
  phoneNumber,
  PriceText,
  safeMediaUrl,
  thumb,
} from "@/components/public/ui";
import { JsonLd } from "@/components/public/json-ld";
import { ShareButton } from "@/components/public/share-button";
import { ViewCount } from "@/components/public/visit-stats";
import { shortLink } from "@/server/share";
import { SITE_URL, absoluteUrl, excerpt, openGraph } from "@/lib/seo";
export const dynamic = "force-dynamic";
/** استعلام واحد للبيانات الوصفية والصفحة في الطلب نفسه. */
const getProductOnce = cache(getProduct);
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await getProductOnce((await params).id);
  if (!p)
    return {
      title: await pageTitle("x.misc.title.productMissing"),
      robots: { index: false },
    };
  // العنوان والوصف بما يبحث به الناس: اسم الطبق + «أكل بيت» + الأسرة والمدينة.
  const vars = { name: p.name, family: p.producerName, city: p.cityName };
  const title = await pageTitle("seo.product.share", vars);
  const price =
    p.price !== null
      ? " " +
        (await pageTitle("seo.product.price", {
          price: p.price,
          unit: p.unit,
        }))
      : "";
  const description = excerpt(
    `${await pageTitle("seo.product.description", { ...vars, price })} ${p.description}`,
  );
  const image = p.imageUrl && safeMediaUrl(p.imageUrl);
  return {
    title: await pageTitle("x.misc.title.product", {
      name: p.name,
      family: p.producerName,
      city: p.cityName,
    }),
    description,
    alternates: { canonical: `/products/${p.id}` },
    openGraph: openGraph({
      title,
      description,
      url: `/products/${p.id}`,
      ...(image ? { images: [{ url: image, alt: p.name }] } : {}),
    }),
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
    },
  };
}
export default async function ProductDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ offer?: string | string[] }>;
}) {
  const [p, texts] = await Promise.all([
    getProductOnce((await params).id),
    getSiteTexts(),
  ]);
  if (!p) notFound();
  const txb = textOf(texts);
  const offer = (await searchParams).offer;
  // وسائل تواصل الأسرة المنتجة المنشورة في صفحتها العامة فقط، لعرضها بعد إرسال الطلب.
  const [family, share, coverage, familyProducts] = await Promise.all([
    getProducer(p.producerSlug),
    shortLink("product", p.id),
    p.delivery && p.deliveryScope !== "kingdom"
      ? deliveryCoverage(p.producerId)
      : null,
    // منتجات الأسرة المتاحة لإضافتها إلى «طلب» (طلب المالك 2026-12-16).
    getProducerProducts(p.producerId),
  ]);
  // مناطق التوصيل بأسمائها في التفاصيل بدل «داخل نطاق التغطية» (قرار المالك 2026-12-07).
  const areaNames = coverage ? coverageNames(coverage) : [];
  // منتجات الأسرة المعروضة بترتيبها: السابق والتالي للسهمين (يدور من الآخر للأول).
  const shown = familyProducts.filter(
    (x) => x.status !== "unavailable" || x.id === p.id,
  );
  const at = shown.findIndex((x) => x.id === p.id);
  const siblings =
    at >= 0 && shown.length > 1
      ? {
          prev: shown[(at - 1 + shown.length) % shown.length],
          next: shown[(at + 1) % shown.length],
        }
      : null;
  const familyPhone = family?.phone ? phoneNumber(family.phone) : null;
  const familyWhatsapp = family?.whatsapp ? phoneNumber(family.whatsapp) : null;
  const image = p.imageUrl && safeMediaUrl(p.imageUrl);
  return (
    <div className="wrap page-space">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: p.name,
          description: excerpt(p.description, 500) || p.name,
          url: absoluteUrl(`/products/${p.id}`),
          ...(image ? { image: absoluteUrl(image) } : {}),
          category: "أكلات شعبية سعودية",
          brand: { "@type": "Brand", name: p.producerName },
          ...(p.price !== null
            ? {
                offers: {
                  "@type": "Offer",
                  url: absoluteUrl(`/products/${p.id}`),
                  priceCurrency: "SAR",
                  price: p.price,
                  availability:
                    p.status === "available"
                      ? "https://schema.org/InStock"
                      : p.status === "preorder"
                        ? "https://schema.org/PreOrder"
                        : "https://schema.org/OutOfStock",
                  seller: {
                    "@type": "Organization",
                    name: p.producerName,
                    url: absoluteUrl(`/producers/${p.producerSlug}`),
                  },
                },
              }
            : {}),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "أكلات جدتنا",
              item: SITE_URL,
            },
            {
              "@type": "ListItem",
              position: 2,
              name: txb("p.layout.t3"),
              item: absoluteUrl("/browse"),
            },
            {
              "@type": "ListItem",
              position: 3,
              name: p.producerName,
              item: absoluteUrl(`/producers/${p.producerSlug}`),
            },
            { "@type": "ListItem", position: 4, name: p.name },
          ],
        }}
      />
      <div className="page-top">
        <Link href="/browse" className="text-link">
          <T k="p.product.t1" />
        </Link>
        <ShareButton
          title={p.name}
          url={share}
          text={(
            texts["product.shareText"] ||
            "{name} من {family}{price} في أكلات جدتنا — منتج رقم {no}"
          )
            .replace("{name}", p.name)
            .replace("{family}", p.producerName)
            .replace(
              "{price}",
              p.price !== null ? ` — ${p.price} ${txb("x.pages.sar")}` : "",
            )
            .replace("{no}", String(p.productNo ?? ""))}
          image={image || null}
        />
      </div>
      <div className="product-detail">
        <div className="product-portrait">
          {/* سهمان يتنقلان بين منتجات الأسرة نفسها دون الرجوع (طلب المالك 2026-12-16). */}
          {siblings && (
            <>
              <Link
                href={`/products/${siblings.prev.id}`}
                className="portrait-arrow portrait-prev"
                aria-label={`${texts["product.prev"] || "المنتج السابق"}: ${siblings.prev.name}`}
                scroll={false}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="24"
                  height="24"
                  aria-hidden="true"
                >
                  <path
                    d="M9 5l7 7-7 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
              <Link
                href={`/products/${siblings.next.id}`}
                className="portrait-arrow portrait-next"
                aria-label={`${texts["product.next"] || "المنتج التالي"}: ${siblings.next.name}`}
                scroll={false}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="24"
                  height="24"
                  aria-hidden="true"
                >
                  <path
                    d="M15 5l-7 7 7 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </>
          )}
          {p.imageUrl && safeMediaUrl(p.imageUrl) ? (
            <img src={thumb(p.imageUrl, 960)} alt={p.name} />
          ) : (
            <div className="portrait-placeholder">
              <span aria-hidden="true">♧</span>
              <p>
                <T k="p.product.t2" />
              </p>
            </div>
          )}
        </div>
        <section>
          {/* «محادثة الأسرة» تحت الصورة مباشرة (طلب المالك 2026-12-16). */}
          <ChatButton
            producerSlug={p.producerSlug}
            className="button secondary product-chat"
            label={texts["product.chat"] || "💬 محادثة الأسرة"}
          />
          <p className="eyebrow">{p.cityName}</p>
          <span className="badge inline">
            {productStatusLabels(texts)[p.status]}
          </span>
          <h1>{p.name}</h1>
          {/* المشاهدات والإعجاب بالمنتج في سطر واحد (طلب المالك 2026-12-17). */}
          <div className="product-social">
            <ViewCount kind="product" id={p.id} />
            <ProductLike productId={p.id} />
          </div>
          {p.notCookingToday && (
            <p role="status" className="muted">
              <T k="p.product.t3" />
            </p>
          )}
          {p.price !== null ? (
            <p className="product-price">
              <PriceText price={p.price} />
              <small> / {p.unit}</small>
            </p>
          ) : (
            // السعر بالاتفاق: رابط يفتح المحادثة برسالة الاستفسار (طلب المالك 2026-12-16).
            <div className="product-price">
              <ChatButton
                producerSlug={p.producerSlug}
                className="price-ask"
                label={texts["msg.priceAsk"] || "السعر بالاتفاق — استفسر عنه"}
                text={priceQuestion(p.name, texts["msg.priceQuestion"])}
              />
            </div>
          )}
          {/* الطلب والاشتراك تحت الصورة مباشرة، وبقية التفاصيل مطوية تحت «تفاصيل» (طلب المالك 2026-12-16). */}
          {p.status !== "unavailable" && (
            <OrderRequestForm
              productId={p.id}
              productName={p.name}
              unit={p.unit}
              price={p.price}
              producerName={p.producerName}
              producerSlug={p.producerSlug}
              contactPhone={familyPhone ?? undefined}
              contactWhatsapp={familyWhatsapp ?? undefined}
              notCookingToday={p.notCookingToday}
              fulfillmentOptions={{
                pickup: Boolean(p.pickup),
                delivery: p.delivery,
                deliveryScope: p.deliveryScope,
              }}
              deliveryAreas={coverage?.areas ?? []}
              hasZones={Boolean(coverage?.zones.length)}
              familyProducts={familyProducts
                .filter((x) => x.status !== "unavailable")
                .map((x) => ({
                  id: x.id,
                  name: x.name,
                  unit: x.unit,
                  price: x.price,
                }))}
              offerId={Array.isArray(offer) ? "invalid" : offer}
              shipping={
                p.deliveryScope === "kingdom"
                  ? {
                      label:
                        texts["delivery.kingdom"] || "شحن لجميع مناطق المملكة",
                      fee: p.shippingFee ?? null,
                    }
                  : undefined
              }
            />
          )}
          <details className="product-more">
            <summary>{texts["product.more"] || "تفاصيل"}</summary>
            {/* زر واضح يفتح مائدة الأسرة مباشرة (طلب المالك 2026-11-27).
                يكبر ويصير المائدة عند الضغط (9.18.2.6، family-table-link.tsx). */}
            <FamilyTableLink
              className="button secondary family-table-link"
              href={`/producers/${p.producerSlug}#family-table`}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <circle cx="12" cy="13" r="7" />
                <circle cx="12" cy="13" r="3.5" />
                <path d="M3 4v5M5 4v5M4 9v11M20 4c-1.5 1-2 3-2 5h2v11" />
              </svg>
              {(texts["product.familyTable"] || "مائدة الأسرة").replace(
                "{name}",
                p.producerName,
              )}
            </FamilyTableLink>
            {p.description && (
              <p className="profile-description">{p.description}</p>
            )}
            <div className="product-facts">
              {p.productNo != null && (
                <p data-testid="product-no">
                  <strong>{texts["product.no"] || "رقم المنتج"}</strong>
                  <span>
                    <bdi>{p.productNo}</bdi>
                  </span>
                </p>
              )}
              <p>
                <strong>
                  <T k="p.product.t4" />
                </strong>
                <span>{p.unit}</span>
              </p>
              {p.createdAt && (
                <p>
                  <strong>
                    <T k="product.addedAt" />
                  </strong>
                  <span>
                    <time dateTime={new Date(p.createdAt).toISOString()}>
                      {siteDateTime(p.createdAt)}
                    </time>
                  </span>
                </p>
              )}
              {p.preparationTime && (
                <p>
                  <strong>
                    <T k="p.product.t5" />
                  </strong>
                  <span>{p.preparationTime}</span>
                </p>
              )}
              <p>
                <strong>
                  <T k="p.product.t6" />
                </strong>
                <span>
                  {p.deliveryScope === "kingdom"
                    ? texts["delivery.kingdom"] || "شحن لجميع مناطق المملكة"
                    : !p.delivery
                      ? txb("x.pages.product.notAvailable")
                      : areaNames.length
                        ? (
                            texts["delivery.areas"] || "التوصيل إلى: {areas}"
                          ).replace("{areas}", areaNames.join("، "))
                        : texts["delivery.coverage"] ||
                          "متاح بالتنسيق مع الأسرة المنتجة"}
                </span>
              </p>
              <p>
                <strong>
                  <T k="p.product.t7" />
                </strong>
                <span>
                  {p.pickup
                    ? txb("x.pages.product.pickupAvailable")
                    : txb("x.pages.product.notAvailable")}
                </span>
              </p>
              {p.deliveryScope === "kingdom" && (
                <p>
                  <strong>
                    <T k="p.product.t8" />
                  </strong>
                  <span>
                    {p.shippingFee == null
                      ? txb("x.pages.product.shippingByAgreement")
                      : `${p.shippingFee} ${txb("x.pages.sar")}`}
                    {texts["delivery.shippingAdded"]
                      ? ` — ${texts["delivery.shippingAdded"]}`
                      : ""}
                  </span>
                </p>
              )}
            </div>
            {p.delivery && p.deliveryScope !== "kingdom" && (
              <LocationCheck producerSlug={p.producerSlug} />
            )}
            <RatingBox
              kind="product"
              target={p.id}
              title={texts["rating.product"] || "تقييم المنتج"}
              prompt={texts["rating.prompt"] || "رأيك مهم؟"}
            />
            {/* التواصل: المحادثة دائمًا، والواتساب والاتصال حسب اختيار الأسرة. */}
            <div className="contact-actions">
              {familyWhatsapp && (
                <a
                  href={`https://wa.me/${familyWhatsapp}?text=${encodeURIComponent(`${(texts["wa.product"] || "السلام عليكم، أستفسر عن «{name}» في أكلات جدتنا").replace("{name}", p.name)}\n${share || SITE_URL}`)}`}
                  className="button secondary"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <T k="x.pages.contact.whatsapp" />
                </a>
              )}
              {familyPhone && (
                <a href={`tel:+${familyPhone}`} className="button secondary">
                  <T k="x.pages.contact.call" />
                </a>
              )}
            </div>
            <p className="muted">
              <T k="p.product.t9" />
            </p>
            <ReportButton productId={p.id} />
            {/* الحقول الفارغة لا تُعرض (قرار المالك 2026-12-15، خطة التحسين: لا إخفاء للمنتج، بل لما لم يُكتب). */}
            {(p.ingredients ||
              p.allergens.length > 0 ||
              p.storage ||
              p.shelfLife ||
              p.story) && (
              <section className="food-information">
                {(p.ingredients ||
                  p.allergens.length > 0 ||
                  p.storage ||
                  p.shelfLife) && (
                  <>
                    <h2>
                      <T k="p.product.t10" />
                    </h2>
                    <div className="information-grid">
                      {p.ingredients && (
                        <div>
                          <h3>
                            <T k="p.product.t11" />
                          </h3>
                          <p>{p.ingredients}</p>
                        </div>
                      )}
                      {p.allergens.length > 0 && (
                        <div>
                          <h3>
                            <T k="p.product.t12" />
                          </h3>
                          <p>{p.allergens.join("، ")}</p>
                        </div>
                      )}
                      {(p.storage || p.shelfLife) && (
                        <div>
                          <h3>
                            <T k="p.product.t13" />
                          </h3>
                          {p.storage && <p>{p.storage}</p>}
                          {p.shelfLife && (
                            <p>
                              <T
                                k="x.pages.product.shelfLife"
                                vars={{ value: p.shelfLife }}
                              />
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}
                {p.story && (
                  <div className="food-story">
                    <p className="eyebrow">
                      <T k="p.product.t14" />
                    </p>
                    <h2>
                      <T k="p.product.t15" />
                    </h2>
                    <p>{p.story}</p>
                  </div>
                )}
              </section>
            )}
          </details>
        </section>
      </div>
      <AdSlot placement="product_page" />
    </div>
  );
}
