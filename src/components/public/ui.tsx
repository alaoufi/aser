import { T } from "@/components/site-texts";
import { LicenseBadge } from "./license-badge";
import Link from "next/link";
import type { Product, Producer } from "@/lib/types";
import { productStatusLabels } from "@/lib/site-texts";
import { Stars } from "./stars";
import { identityProps } from "@/lib/brand";

/** الأسماء الأصلية لحالة المنتج؛ الصفحات تمرر المعدّل من «نصوص الموقع». */
export const availability = productStatusLabels();
/** رقم بالأرقام العربية كبقية الموقع. */
export const countLabel = (n: number) =>
  new Intl.NumberFormat("ar-SA-u-nu-latn").format(n);
/** نص السعر؛ t من «نصوص الموقع» (x.widgets.ui.askPrice وx.widgets.ui.priceSar)، والأصلي إن غاب. */
export function priceLabel(
  price: number | null,
  t: { ask?: string; sar?: string } = {},
) {
  return price === null
    ? t.ask || "استفسر عن السعر"
    : t.sar
      ? t.sar.replace("{price}", () => countLabel(price))
      : `${new Intl.NumberFormat("ar-SA-u-nu-latn").format(price)} ر.س`;
}
/** السعر في البطاقات من «نصوص الموقع» (النص نفسه الذي تعيده priceLabel). */
export function PriceText({ price }: { price: number | null }) {
  return price === null ? (
    <T k="x.widgets.ui.askPrice" />
  ) : (
    <T k="x.widgets.ui.priceSar" vars={{ price: countLabel(price) }} />
  );
}
export function safeUrl(url: string) {
  try {
    const u = new URL(url);
    return ["http:", "https:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
export function safeMediaUrl(url: string) {
  return /^\/api\/media\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
    url,
  )
    ? url
    : safeUrl(url);
}
/**
 * رابط مصغّر لصورة من الموقع بعرض محدد (240 أو 480 أو 960)؛ الروابط الخارجية تبقى كما هي.
 * البطاقات تعرض الصورة بعرض 120–300px، فلا داعي لتنزيل الأصل بعرض 2000px.
 */
export function thumb(url: string, width: 160 | 240 | 320 | 440 | 480 | 960) {
  return url.startsWith("/api/media/") ? `${url}?w=${width}` : url;
}
/** مقاسات بطاقة المنتج للمتصفح يختار منها حسب عرض الشاشة وكثافتها (سرعة الجوال، 2026-12-23). */
function cardSrcSet(url: string) {
  return url.startsWith("/api/media/")
    ? ([160, 320, 440] as const).map((w) => `${thumb(url, w)} ${w}w`).join(", ")
    : undefined;
}
export function phoneNumber(phone: string) {
  let n = phone.replace(/[\s()+-]/g, "");
  if (/^05\d{8}$/.test(n)) n = "966" + n.slice(1);
  else if (n.startsWith("00")) n = n.slice(2);
  return /^[1-9]\d{6,14}$/.test(n) ? n : null;
}
export function EmptyState({ title, text }: { title?: string; text?: string }) {
  return (
    <div className="empty-state">
      <span aria-hidden="true" className="empty-icon">
        ✧
      </span>
      <h3>{title ?? <T k="x.widgets.ui.emptyTitle" />}</h3>
      <p>{text ?? <T k="x.widgets.ui.emptyText" />}</p>
    </div>
  );
}
/** المنتج يدمج الهويتين: خلفية أسرته وزخرفتها وتأثيرها، داخل إطار قسمه. */
export function productIdentity(p: Product) {
  return identityProps(p.producerId ?? p.id, p.brand, {
    categoryId: p.primaryCategory ?? p.categoryIds?.[0],
    chosen: p.frame,
  });
}
export function ProductCard({
  product: p,
  labels = availability,
  extra,
  priority = false,
}: {
  product: Product;
  /** أول صف ظاهر: تُحمَّل صورته فورًا وبأولوية، فهي أكبر ما يظهر أولًا في «تصفح» على الجوال. */
  priority?: boolean;
  /** أسماء حالة المنتج من «نصوص الموقع». */
  labels?: Record<string, string>;
  /** إضافة أسفل البطاقة (عدد المشاهدات في صفحة الأسرة). */
  extra?: React.ReactNode;
}) {
  const id = productIdentity(p);
  return (
    <Link
      href={`/products/${p.id}`}
      className={`product-card ${id.className}`}
      style={id.style}
    >
      <div className="card-image">
        {p.imageUrl && safeMediaUrl(p.imageUrl) ? (
          <img
            src={thumb(p.imageUrl, 480)}
            srcSet={cardSrcSet(p.imageUrl)}
            // الجوال 3 أعمدة، والحاسب بطاقات حتى ~220px.
            sizes="(max-width: 600px) 34vw, 220px"
            alt={p.name}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            decoding="async"
          />
        ) : (
          <span aria-hidden="true">♧</span>
        )}
        <span className="badge">
          {p.notCookingToday ? <T k="c.ui.t2" /> : labels[p.status]}
        </span>
        {/* عدد طلباته: شارة رقم على الصورة (قرار المالك 2026-11-26). */}
        {(p.orderCount ?? 0) > 0 && (
          <span className="order-badge">
            <span aria-hidden="true">{countLabel(p.orderCount ?? 0)}</span>
            <span className="sr-only">
              <T
                k="count.productOrders"
                vars={{ n: countLabel(p.orderCount ?? 0) }}
              />
            </span>
          </span>
        )}
      </div>
      <div className="card-body">
        <small>
          {p.cityName} · {p.producerName}
        </small>
        <h3>{p.name}</h3>
        <p>
          <PriceText price={p.price} />{" "}
          {p.price !== null && <small>/ {p.unit}</small>}
        </p>
        {p.deliveryScope === "kingdom" && (
          <small className="shipping-badge">
            <T k="c.ui.t1" />
          </small>
        )}
        {/* عدد الإعجابات على البطاقة (طلب المالك 2026-12-18). */}
        <small className="card-likes">
          <span aria-hidden="true">♥ {countLabel(p.likeCount ?? 0)}</span>
          <span className="sr-only">
            <T
              k="product.likesCount"
              vars={{ n: countLabel(p.likeCount ?? 0) }}
            />
          </span>
        </small>
        {extra}
      </div>
    </Link>
  );
}
/** اسم المنطقة على البطاقة بلا كلمة «منطقة»: «منطقة الرياض» ← «الرياض». */
function shortRegion(name: string | null | undefined) {
  return (name ?? "").replace(/^\s*(?:ال)?منطقة\s+/, "").trim();
}
export function ProducerCard({ producer: p }: { producer: Producer }) {
  const id = identityProps(p.id ?? p.slug, p.brand);
  return (
    <Link
      href={`/producers/${p.slug}`}
      className={`producer-card ${id.className}`}
      style={id.style}
    >
      {/* الشعار إن أضافته الأسرة، وإلا لا شيء (لا حروف بدله، قرار المالك 2026-11-26). */}
      {p.logoUrl && safeMediaUrl(p.logoUrl) && (
        <div className="producer-avatar">
          <img src={p.logoUrl} alt="" loading="lazy" />
          {/* عدد منتجاتها المعروضة على شعارها (قرار المالك 2026-11-27). */}
          {(p.productCount ?? 0) > 0 && (
            <span className="logo-count">
              {countLabel(p.productCount ?? 0)}
            </span>
          )}
        </div>
      )}
      <div className="producer-card-content">
        {/* المنطقة والمدينة شارتان بلونين (طلب المالك 2026-12-17)؛ النص «المنطقة · المدينة» كما هو. */}
        <small className="producer-location">
          {/* بلا كلمة «منطقة»، والاسم من كلمتين أصغر وأغمق (طلب المالك 2026-12-18). */}
          <span
            className={`loc-region${/\s/.test(shortRegion(p.regionName)) ? " is-long" : ""}`}
          >
            {shortRegion(p.regionName)}
          </span>
          <span className="loc-sep"> · </span>
          <span className="loc-city">{p.cityName}</span>
        </small>
        <h3>{p.name}</h3>
        {p.description && (
          <p className="producer-description">{p.description}</p>
        )}
        <div className="producer-tags">
          <LicenseBadge license={p.license} />
          {/* التقييم في شارة بارزة برقمه (طلب المالك 2026-12-17). */}
          <span
            className={`stars rating-pill${p.ratingAverage == null ? " is-empty" : ""}`}
          >
            {p.ratingAverage != null && (
              <b className="rating-num" aria-hidden="true">
                {p.ratingAverage.toFixed(1)}
              </b>
            )}
            <Stars
              value={p.ratingAverage ?? null}
              count={p.ratingCount ?? 0}
              size={14}
            />
          </span>
          {p.notCookingToday && (
            <span>
              <T k="c.ui.t2" />
            </span>
          )}
          <span>
            <T
              k={p.delivery ? "x.widgets.ui.delivery" : "x.widgets.ui.pickup"}
            />
          </span>
          {(p.orderCount ?? 0) > 0 && (
            <span className="order-count">
              <T
                k="count.familyOrders"
                vars={{ n: countLabel(p.orderCount ?? 0) }}
              />
            </span>
          )}
        </div>
        {/* بلا شعار: العدد تحت التقييم (طلب المالك 2026-11-29: كان في الزاوية يغطي المنطقة والاسم).
            ولقارئ الشاشة «{n} منتج» دائمًا. */}
        {(p.productCount ?? 0) > 0 && (
          <span
            className={`product-count-badge${p.logoUrl && safeMediaUrl(p.logoUrl) ? " sr-only" : ""}`}
          >
            <T
              k="count.familyProducts"
              vars={{ n: countLabel(p.productCount ?? 0) }}
            />
          </span>
        )}
      </div>
      <span className="producer-card-arrow" aria-hidden="true">
        ←
      </span>
    </Link>
  );
}
export function SectionHeading({
  eyebrow,
  title,
  href,
  label,
}: {
  eyebrow?: string;
  title: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {href && (
        <Link className="text-link" href={href}>
          {label ?? <T k="x.widgets.ui.viewAll" />}{" "}
          <span aria-hidden="true">←</span>
        </Link>
      )}
    </div>
  );
}

/** نص من الإدارة: السطر الجديد يظهر كسطر جديد. */
export function Lines({ text }: { text: string }) {
  const parts = text.split("\n");
  return parts.map((line, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: الأسطر ثابتة الترتيب
    <span key={i}>
      {line}
      {i < parts.length - 1 && <br />}
    </span>
  ));
}
