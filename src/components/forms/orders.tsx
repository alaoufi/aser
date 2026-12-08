"use client";
import { SITE_URL } from "@/lib/seo";
import { useCallback, useEffect, useRef, useState } from "react";
import { regionOf } from "@/lib/region-of";
import type { LatLng } from "@/lib/geo";
import { ORDERS_CHANGED } from "@/components/public/order-alert";
import { LocationInput, LocationLink } from "./location-share";
import { RatingBox } from "./rating-box";
import { useTx } from "@/components/site-texts";
import { ChatButton, OrderChatButton } from "./chat";
import { DirectoryButton } from "./directory";
import { DeleteAccountSection } from "./delete-account";
import {
  AccountShell,
  Guard,
  LoginForm,
  Message,
  api,
  s,
  useSession,
} from "./shared";
const meals: Record<string, string> = {
  breakfast: "فطور",
  lunch: "غداء",
  dinner: "عشاء",
  occasion: "مناسبة",
};
const statuses: Record<string, string> = {
  pending: "بانتظار اتفاق الأسرة المنتجة",
  accepted: "قبلته الأسرة المنتجة",
  preparing: "قيد التجهيز لدى الأسرة المنتجة",
  ready: "جاهز للتسليم",
  declined: "اعتذرت الأسرة المنتجة",
  completed: "مكتمل",
  cancelled: "ملغى",
};
// مراحل تنفيذ الطلب كما تراها الأسرة المنتجة، وأزرار الانتقال من كل مرحلة.
const stages = [
  ["pending", "جديد"],
  ["accepted", "مقبول"],
  ["preparing", "قيد التجهيز"],
  ["ready", "جاهز"],
  ["completed", "تم التسليم"],
] as const;
const producerStatus: Record<string, string> = {
  pending: "طلب جديد بانتظار ردك",
  accepted: "مقبول — ابدأ التجهيز في موعده",
  preparing: "قيد التجهيز",
  ready: "جاهز للتسليم",
  completed: "تم التسليم",
  declined: "اعتذرتَ عن الطلب",
  cancelled: "ملغى",
};
type Action = {
  to: string;
  label: string;
  primary?: boolean;
  confirm?: string;
};
const actions: Record<string, Action[]> = {
  pending: [
    { to: "accepted", label: "قبول الطلب", primary: true },
    {
      to: "declined",
      label: "اعتذار",
      confirm: "الاعتذار عن هذا الطلب نهائي. متأكد؟",
    },
  ],
  accepted: [
    { to: "preparing", label: "بدء التجهيز", primary: true },
    { to: "cancelled", label: "إلغاء", confirm: "إلغاء الطلب نهائي. متأكد؟" },
  ],
  preparing: [
    { to: "ready", label: "الطلب جاهز", primary: true },
    { to: "cancelled", label: "إلغاء", confirm: "إلغاء الطلب نهائي. متأكد؟" },
  ],
  ready: [
    { to: "completed", label: "تم التسليم", primary: true },
    { to: "cancelled", label: "إلغاء", confirm: "إلغاء الطلب نهائي. متأكد؟" },
  ],
};
const groups = [
  { title: "طلبات جديدة", match: ["pending"] },
  { title: "قيد التنفيذ", match: ["accepted", "preparing", "ready"] },
  { title: "منتهية", match: ["completed", "declined", "cancelled"] },
];
function whatsapp(phone: string, product: string) {
  const digits = phone.replace(/\D/g, "");
  const text = `السلام عليكم، بخصوص طلبك (${product}) من أكلات جدتنا\n${SITE_URL}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
type FulfillmentOptions = {
  pickup: boolean;
  delivery: boolean;
  deliveryScope?: string | null;
};
const methods: Record<string, string> = {
  pickup: "تسليم مباشر",
  delivery: "توصيل",
};
function offeredMethods(o?: FulfillmentOptions) {
  if (!o) return [] as ("pickup" | "delivery")[];
  return [
    ...(o.pickup ? (["pickup"] as const) : []),
    ...(o.delivery || o.deliveryScope === "kingdom"
      ? (["delivery"] as const)
      : []),
  ];
}
type Draft = {
  fulfillmentOptions?: FulfillmentOptions;
  fulfillment?: string | null;
  deliveryLocation?: string | null;
  notCookingToday?: boolean;
  productId: string;
  productName: string;
  quantity: number;
  meal: string;
  days: number;
  notes: string;
};
type Order = {
  id: string;
  productId: string;
  snapshot: {
    productName: string;
    producerName: string;
    unit: string;
    price: number | null;
    offer: { label: string; price: number | null } | null;
  };
  name: string;
  phone: string;
  quantity: number;
  meal: string;
  days: number;
  startDate: string;
  endDate: string;
  notes: string;
  status: string;
  fulfillment?: "pickup" | "delivery" | null;
  deliveryLocation?: string | null;
  /** للعميل: موقع التسليم المباشر بعد قبول الأسرة طلبه. */
  pickupLocation?: string | null;
  isNew?: boolean;
  /** للأسرة فقط: صاحب الطلب لتقييمه. */
  customerId?: string | null;
  /** للأسرة فقط: المندوب المسند لتوصيل الطلب. */
  courierUserId?: string | null;
  courierName?: string | null;
  courierStatus?: "assigned" | "delivered" | null;
  courierPickup?: string | null;
  familyPickup?: string | null;
  /** للأسرة: المندوب اختاره العميل بنفسه (لا تغيّره الأسرة). */
  courierByCustomer?: boolean | null;
  /** للعميل: جوال مندوب طلبه، وهل اختاره هو. */
  courierPhone?: string | null;
  courierByMe?: boolean | null;
};
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
type Summary = {
  name: string;
  phone: string;
  quantity: number;
  meal: string;
  startDate: string;
  period: string;
  notes: string;
  fulfillment?: string;
  deliveryLocation?: string;
  deliveryArea?: string;
};
function periodLabel(payload: Record<string, unknown>) {
  if (payload.endDate) return `حتى ${payload.endDate}`;
  const days = Number(payload.days);
  if (days === 1) return "يوم واحد";
  if (days === 7) return "أسبوع (7 أيام)";
  if (days === 30) return "شهر (30 يومًا)";
  return `${days} أيام`;
}
export function OrderRequestForm({
  notCookingToday = false,
  productId,
  productName,
  offerId,
  initialDraft,
  unit,
  price,
  producerName,
  producerSlug,
  contactPhone,
  contactWhatsapp,
  shipping,
  fulfillmentOptions,
  deliveryAreas = [],
  hasZones = false,
}: {
  /** مناطق توصيل الأسرة: يختار العميل منطقته، وخارجها يُعتذر عن الطلب. */
  deliveryAreas?: { id: string; label: string; regionId?: string }[];
  /** للأسرة مناطق مرسومة على الخريطة: يُفحص موقع العميل بها تلقائيًا. */
  hasZones?: boolean;
  /** طرق التسليم التي تقدمها الأسرة؛ يختار العميل منها. */
  fulfillmentOptions?: FulfillmentOptions;
  /** الشحن لكل المملكة: رسومه تضاف على السعر (بلا رسوم = بالاتفاق). */
  shipping?: { label: string; fee: number | null };
  notCookingToday?: boolean;
  productId: string;
  productName: string;
  offerId?: string;
  initialDraft?: Draft;
  unit?: string;
  price?: number | null;
  producerName?: string;
  producerSlug?: string;
  contactPhone?: string;
  contactWhatsapp?: string;
}) {
  const session = useSession();
  const minStart = notCookingToday
    ? new Date(new Date(today() + "T00:00:00Z").getTime() + 86400000)
        .toISOString()
        .slice(0, 10)
    : today();
  const [mode, setMode] = useState("days");
  const offered = offeredMethods(
    fulfillmentOptions ?? initialDraft?.fulfillmentOptions,
  );
  const { tx, txb } = useTx();
  const [area, setArea] = useState("");
  // توثيق الموقع آليًا (قرار المالك 2026-12-08): إحداثيات موقع التوصيل، وحكم نطاق الأسرة عليها.
  const [coords, setCoords] = useState<LatLng | null>(null);
  const [areaPicked, setAreaPicked] = useState(false);
  const [zoneStatus, setZoneStatus] = useState<"inside" | "outside" | null>(
    null,
  );
  const onCoords = useCallback((p: LatLng | null) => setCoords(p), []);
  const [method, setMethod] = useState<string>(
    initialDraft?.fulfillment &&
      offered.includes(initialDraft.fulfillment as "pickup")
      ? initialDraft.fulfillment
      : offered.length === 1
        ? offered[0]
        : "",
  );
  // التوصيل ضمن مناطق الأسرة: يختار العميل منطقته، و«غير موجودة» = اعتذار قبل الإرسال.
  const askArea =
    method === "delivery" &&
    deliveryAreas.length > 0 &&
    (fulfillmentOptions ?? initialDraft?.fulfillmentOptions)?.deliveryScope !==
      "kingdom";
  // منطقة موقع العميل الإدارية: تختار نطاقه من القائمة إن كان وحيدًا في منطقته، وتنبّه إن لم يكن للأسرة نطاق فيها.
  const detectedRegion = coords ? regionOf(coords) : null;
  const regionAreas = detectedRegion
    ? deliveryAreas.filter((a) => a.regionId === detectedRegion)
    : [];
  useEffect(() => {
    if (!askArea || areaPicked || regionAreas.length !== 1) return;
    setArea(regionAreas[0].id);
  }, [askArea, areaPicked, regionAreas]);
  // مناطق الخريطة: يُسأل الخادم عن الدبوس (لا يُحفظ الموقع).
  useEffect(() => {
    if (method !== "delivery" || !hasZones || !coords || !producerSlug) {
      setZoneStatus(null);
      return;
    }
    let active = true;
    api<{ covered: boolean; hasZones: boolean }>("/api/coverage/check", {
      method: "POST",
      body: JSON.stringify({
        producer: producerSlug,
        lat: coords[0],
        lng: coords[1],
      }),
    })
      .then((r) => {
        if (active) setZoneStatus(r.covered ? "inside" : "outside");
      })
      .catch(() => active && setZoneStatus(null));
    return () => {
      active = false;
    };
  }, [method, hasZones, coords, producerSlug]);
  const chosenListArea = askArea && area !== "" && area !== "other";
  const regionOutside =
    askArea &&
    !hasZones &&
    !areaPicked &&
    Boolean(detectedRegion) &&
    regionAreas.length === 0;
  const zoneOutside =
    method === "delivery" && zoneStatus === "outside" && !chosenListArea;
  const outside = (askArea && area === "other") || zoneOutside || regionOutside;
  const inside =
    method === "delivery" &&
    !outside &&
    (zoneStatus === "inside" || (Boolean(coords) && chosenListArea));
  const [selectedOffer, setSelectedOffer] = useState<{
    id: string;
    productId: string;
    title: string;
    price: number | null;
    terms: string;
    meal: string;
  } | null>(null);
  const [offerReady, setOfferReady] = useState(!offerId),
    [offerError, setOfferError] = useState("");
  useEffect(() => {
    let active = true;
    setSelectedOffer(null);
    setOfferError("");
    setOfferReady(!offerId);
    if (!offerId || !session.ready)
      return () => {
        active = false;
      };
    api<{
      offer: {
        id: string;
        productId: string;
        title: string;
        price: number | null;
        terms: string;
        meal: string;
      };
    }>(
      `/api/offers/${encodeURIComponent(offerId)}?productId=${encodeURIComponent(productId)}`,
    )
      .then(({ offer }) => {
        if (!active) return;
        if (offer.id !== offerId || offer.productId !== productId)
          throw new Error("العرض غير متاح لهذا المنتج");
        setSelectedOffer(offer);
      })
      .catch((e) => {
        if (active) setOfferError((e as Error).message);
      })
      .finally(() => {
        if (active) setOfferReady(true);
      });
    return () => {
      active = false;
    };
  }, [offerId, productId, session.ready, session.user?.id]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState(""),
    [review, setReview] = useState<{
      payload: Record<string, unknown>;
      summary: Summary;
    } | null>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const receiptHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);
  useEffect(() => {
    if (receipt) receiptHeading.current?.focus();
  }, [receipt]);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  // الخطوة 1: مراجعة الطلب قبل الإرسال.
  function prepare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (offerId && (!offerReady || !selectedOffer)) {
      setError("لا يمكن إرسال الطلب قبل التحقق من إتاحة العرض");
      return;
    }
    setError("");
    if (offered.length > 1 && !method) {
      setError("اختر طريقة الاستلام: تسليم مباشر أو توصيل.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const payload = {
      productId,
      ...(offerId ? { offerId } : {}),
      name: form.get("name"),
      phone: form.get("phone"),
      quantity: Number(form.get("quantity")),
      meal: selectedOffer?.meal ?? form.get("meal"),
      startDate: form.get("startDate"),
      ...(mode === "endDate"
        ? { endDate: form.get("endDate") }
        : {
            days:
              mode === "month"
                ? 30
                : mode === "week"
                  ? 7
                  : Number(form.get("days")),
          }),
      notes: form.get("notes"),
      ...(method ? { fulfillment: method } : {}),
      ...(method === "delivery"
        ? { deliveryLocation: String(form.get("deliveryLocation") ?? "") }
        : {}),
      ...(askArea && area ? { deliveryArea: area } : {}),
    };
    setReview({
      payload,
      summary: {
        name: String(payload.name ?? ""),
        phone: String(payload.phone ?? ""),
        quantity: Number(payload.quantity),
        meal: String(payload.meal ?? ""),
        startDate: String(payload.startDate ?? ""),
        period: periodLabel(payload),
        notes: String(payload.notes ?? ""),
        fulfillment: method || undefined,
        deliveryLocation:
          method === "delivery"
            ? String(form.get("deliveryLocation") ?? "")
            : undefined,
        deliveryArea: askArea
          ? deliveryAreas.find((a) => a.id === area)?.label
          : undefined,
      },
    });
  }
  // الخطوة 2: تأكيد الإرسال.
  async function submit() {
    if (!review) return;
    setError("");
    setBusy(true);
    const payload = review.payload;
    const encoded = JSON.stringify(payload);
    if (attempt.current?.payload !== encoded)
      attempt.current = { payload: encoded, key: crypto.randomUUID() };
    try {
      const result = await api<{ id: string }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({ ...payload, requestKey: attempt.current.key }),
      });
      setReceipt(result.id);
      setReview(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const contact = (
    <div className={s.actions}>
      {contactPhone && (
        <a className={s.contact} href={`tel:+${contactPhone}`}>
          اتصال بالأسرة المنتجة
        </a>
      )}
      {contactWhatsapp && (
        <a
          className={s.contact}
          href={`https://wa.me/${contactWhatsapp}?text=${encodeURIComponent(
            `السلام عليكم، أرسلت طلب (${productName}) من أكلات جدتنا${receipt ? ` — رقم الطلب ${receipt.slice(0, 8)}` : ""}\n${SITE_URL}`,
          )}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          واتساب الأسرة المنتجة
        </a>
      )}
    </div>
  );
  const summaryOf = (x: Summary) => (
    <dl className={s.orderFacts}>
      <div>
        <dt>المنتج</dt>
        <dd>
          {productName}
          {producerName ? ` — ${producerName}` : ""}
        </dd>
      </div>
      {selectedOffer && (
        <div>
          <dt>العرض</dt>
          <dd>{selectedOffer.title}</dd>
        </div>
      )}
      <div>
        <dt>الكمية لكل يوم</dt>
        <dd>
          {x.quantity} {unit ?? ""}
        </dd>
      </div>
      <div>
        <dt>الوجبة</dt>
        <dd>{meals[x.meal] ?? x.meal}</dd>
      </div>
      <div>
        <dt>من تاريخ</dt>
        <dd>
          <bdi>{x.startDate}</bdi>
        </dd>
      </div>
      <div>
        <dt>المدة</dt>
        <dd>{x.period}</dd>
      </div>
      <div>
        <dt>السعر</dt>
        <dd>
          {(selectedOffer ? selectedOffer.price : price) == null
            ? "بالاتفاق مع الأسرة المنتجة"
            : `${selectedOffer ? selectedOffer.price : price} ر.س للوحدة، قبل الاتفاق`}
        </dd>
      </div>
      {shipping && (
        <div>
          <dt>الشحن</dt>
          <dd>
            {shipping.label}:{" "}
            {shipping.fee === null
              ? "رسوم الشحن بالاتفاق"
              : `${shipping.fee} ر.س تضاف على السعر`}
          </dd>
        </div>
      )}
      {x.fulfillment && (
        <div>
          <dt>طريقة الاستلام</dt>
          <dd>
            {methods[x.fulfillment]}
            {x.fulfillment === "pickup"
              ? " — يظهر لك موقع الأسرة بعد قبول طلبك"
              : x.deliveryLocation
                ? ` — إلى: ${x.deliveryArea ? `${x.deliveryArea} — ` : ""}${x.deliveryLocation}`
                : ""}
          </dd>
        </div>
      )}
      <div>
        <dt>باسم</dt>
        <dd>
          {x.name} — <bdi dir="ltr">{x.phone}</bdi>
        </dd>
      </div>
      {x.notes && (
        <div>
          <dt>ملاحظاتك</dt>
          <dd>{x.notes}</dd>
        </div>
      )}
    </dl>
  );
  const [sent, setSent] = useState<Summary | null>(null);
  useEffect(() => {
    if (review) setSent(review.summary);
  }, [review]);
  return (
    <section
      className={s.card}
      aria-label="طلب المنتج"
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h2>طلب {productName}</h2>
      {notCookingToday && (
        <p role="status" className={s.notice}>
          لا يوجد طبخ اليوم؛ اختر تاريخ بداية من الغد.
        </p>
      )}
      <p className={s.notice}>
        إرسال طلب مبدئي للأسرة المنتجة. تأكيد التوفر والاتفاق والسداد خارج
        الموقع؛ لا دفع أو تجديد تلقائي.
      </p>
      {offerId && !offerReady && <p role="status">جارٍ التحقق من العرض…</p>}
      {selectedOffer && (
        <div className={s.notice}>
          <h3>{selectedOffer.title}</h3>
          <p>
            سعر العرض للوحدة:{" "}
            {selectedOffer.price === null
              ? "بالاتفاق"
              : `${selectedOffer.price} ر.س`}
          </p>
          <p>شروط الأسرة المنتجة: {selectedOffer.terms}</p>
          <p>تتحقق الأسرة المنتجة من شروط الاستحقاق خارج الموقع.</p>
        </div>
      )}
      <Message error={offerError || error} />
      {receipt ? (
        <div role="status" className={s.confirmation}>
          <h3 ref={receiptHeading} tabIndex={-1}>
            <span aria-hidden="true">✓</span> تم إرسال طلبك للأسرة المنتجة
          </h3>
          <p>
            رقم الطلب: <bdi dir="ltr">{receipt.slice(0, 8)}</bdi>
          </p>
          <p>اذكر رقم الطلب عند التواصل مع الأسرة المنتجة.</p>
          {sent && summaryOf(sent)}
          <h4>الخطوة التالية</h4>
          <p>
            ستراجع الأسرة المنتجة طلبك وتتواصل معك على جوالك لتأكيد التوفر
            والسعر والاستلام. السداد والاتفاق خارج الموقع.
          </p>
          {(contactPhone || contactWhatsapp) && (
            <>
              <p>للاستعجال أو الاستفسار تواصل مع الأسرة المنتجة مباشرة:</p>
              {contact}
            </>
          )}
          {session.user ? (
            <p>
              <a href="/orders">تابع حالة طلبك من «طلباتي» ←</a>
            </p>
          ) : (
            <p className={s.muted}>
              طلب الضيف لا يظهر في سجل حساب. احتفظ برقم المرجع، أو{" "}
              <a href="/login">أنشئ حسابًا</a> لمتابعة طلباتك القادمة.
            </p>
          )}
          {producerSlug && (
            <p>
              <a href={`/producers/${producerSlug}`}>صفحة الأسرة المنتجة ←</a>
            </p>
          )}
        </div>
      ) : !session.ready ? (
        <p role="status">جارٍ التحقق من الدخول…</p>
      ) : (
        <>
          {/* الزائر يكتب طلبه كاملًا، ثم يسجّل تسجيلًا ميسّرًا ويكمل طلبه دون أن يفقده (قرار المالك 2026-12-08). */}
          {review && !session.user && (
            <section
              className={s.confirmation}
              aria-label={txb("order.signupTitle")}
              data-testid="order-signup"
            >
              <h3 ref={reviewHeading} tabIndex={-1}>
                {tx("order.signupTitle")}
              </h3>
              <p className={s.muted}>{tx("order.signupBody")}</p>
              <LoginForm
                quick={{ name: review.summary.name }}
                onVerified={(user) =>
                  setReview((r) =>
                    r
                      ? {
                          ...r,
                          payload: { ...r.payload, phone: user.phone },
                          summary: { ...r.summary, phone: user.phone },
                        }
                      : r,
                  )
                }
              />
              <button
                type="button"
                className={s.buttonSecondary}
                onClick={() => setReview(null)}
              >
                {txb("order.signupBack")}
              </button>
            </section>
          )}
          {review && session.user && (
            <section className={s.confirmation} aria-label="مراجعة الطلب">
              <h3 ref={reviewHeading} tabIndex={-1}>
                راجع طلبك قبل الإرسال
              </h3>
              {summaryOf(review.summary)}
              <p className={s.muted}>
                بالإرسال يصل الطلب للأسرة المنتجة كطلب مبدئي، وتتواصل معك
                لتأكيده.
              </p>
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.button}
                  disabled={busy}
                  onClick={submit}
                >
                  {busy ? "جارٍ إرسال الطلب…" : "تأكيد وإرسال الطلب"}
                </button>
                <button
                  type="button"
                  className={s.buttonSecondary}
                  disabled={busy}
                  onClick={() => setReview(null)}
                >
                  تعديل الطلب
                </button>
              </div>
            </section>
          )}
          <form className={s.form} onSubmit={prepare} hidden={Boolean(review)}>
            <div
              className={s.grid}
              style={{
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(100%,240px),1fr))",
              }}
            >
              <label className={s.field}>
                الاسم
                <input
                  key={session.user?.id ?? "guest-name"}
                  name="name"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={session.user?.name}
                />
              </label>
              {session.user && (
                <label className={s.field}>
                  الجوال
                  <input
                    key={session.user.phone}
                    name="phone"
                    type="tel"
                    dir="ltr"
                    autoComplete="tel"
                    readOnly
                    maxLength={30}
                    defaultValue={session.user.phone}
                  />
                </label>
              )}
              <label className={s.field}>
                الكمية لكل يوم
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  max={1000}
                  step={1}
                  required
                  defaultValue={initialDraft?.quantity ?? 1}
                />
              </label>
              <label className={s.field}>
                <span className="sr-only">الوجبة</span>
                <select
                  name="meal"
                  required
                  key={selectedOffer?.id ?? "no-offer"}
                  disabled={Boolean(selectedOffer)}
                  defaultValue={selectedOffer?.meal ?? initialDraft?.meal ?? ""}
                >
                  <option value="" disabled>
                    اختر الوجبة
                  </option>
                  {Object.entries(meals).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={s.field}>
                تاريخ البداية
                <input name="startDate" type="date" required min={minStart} />
              </label>
              <label className={s.field}>
                <span className="sr-only">طريقة تحديد المدة</span>
                <select value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="" disabled>
                    اختر المدة
                  </option>
                  <option value="days">عدد الأيام</option>
                  <option value="endDate">حتى تاريخ معين (شامل)</option>
                  <option value="week">أسبوع (7 أيام)</option>
                  <option value="month">شهر (30 يومًا)</option>
                </select>
              </label>
              {mode === "days" && (
                <label className={s.field}>
                  عدد الأيام
                  <input
                    name="days"
                    type="number"
                    min={1}
                    max={366}
                    step={1}
                    required
                    defaultValue={initialDraft?.days ?? 1}
                  />
                </label>
              )}
              {mode === "endDate" && (
                <label className={s.field}>
                  تاريخ النهاية (شامل)
                  <input name="endDate" type="date" min={minStart} required />
                </label>
              )}
            </div>
            {offered.length > 0 && (
              <fieldset>
                <legend>طريقة الاستلام</legend>
                <div className={s.checks}>
                  {offered.map((m) => (
                    <label key={m}>
                      <input
                        type="radio"
                        name="fulfillment"
                        value={m}
                        checked={method === m}
                        onChange={() => setMethod(m)}
                        required
                      />
                      {m === "pickup"
                        ? "تسليم مباشر (أستلم من موقع الأسرة)"
                        : "توصيل (لموقعي)"}
                    </label>
                  ))}
                </div>
                {method === "pickup" && (
                  <p className={s.muted}>
                    يظهر لك موقع التسليم في «طلباتي» بعد قبول الأسرة طلبك.
                  </p>
                )}
              </fieldset>
            )}
            {askArea && (
              <label className={s.field}>
                {tx("order.area")}
                <select
                  name="deliveryArea"
                  value={area}
                  onChange={(e) => {
                    setArea(e.target.value);
                    setAreaPicked(true);
                  }}
                  required
                  aria-describedby="order-area-hint"
                >
                  <option value="">{tx("order.areaPick")}</option>
                  {deliveryAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                  <option value="other">{tx("order.areaOther")}</option>
                </select>
                <small id="order-area-hint" className={s.muted}>
                  {tx("order.areaHint")}
                </small>
              </label>
            )}
            {method === "delivery" && (
              <LocationInput
                name="deliveryLocation"
                label="موقع التوصيل"
                hint="اكتب عنوانك أو الصق رابط موقعك من الخرائط، أو اضغط «استخدم موقعي الحالي». يصل للأسرة مع الطلب."
                defaultValue={initialDraft?.deliveryLocation}
                required
                autoLocate={
                  (fulfillmentOptions ?? initialDraft?.fulfillmentOptions)
                    ?.deliveryScope !== "kingdom"
                }
                onCoords={onCoords}
              />
            )}
            {inside && (
              <p className={s.notice} role="status" data-testid="order-inside">
                {tx("order.coverageInside")}
              </p>
            )}
            <label className={s.field}>
              ملاحظات
              <textarea
                name="notes"
                maxLength={2000}
                defaultValue={initialDraft?.notes}
              />
            </label>
            {/* خارج مناطق الأسرة: اعتذار بدل زر الطلب (قرار المالك 2026-12-07). */}
            {outside ? (
              <div className={s.error} role="alert" data-testid="order-outside">
                <p>
                  {tx("order.areaApology", {
                    product: productName,
                    family: producerName ?? "",
                  })}
                </p>
                {/* مراسلة الأسرة برسالة مقترحة يكملها العميل (قرار المالك 2026-12-07). */}
                {producerSlug && (
                  <ChatButton
                    producerSlug={producerSlug}
                    className={s.buttonSecondary}
                    label={tx("order.areaChat")}
                    // الرسالة بموقع العميل المكتوب إن وُجد؛ تُرسل فور فتح المحادثة.
                    text={(button) => {
                      const where = (
                        button.form?.elements.namedItem("deliveryLocation") as
                          HTMLInputElement | HTMLTextAreaElement | null
                      )?.value.trim();
                      return tx("order.areaChatText", {
                        product: productName,
                        area: where || tx("order.areaChatUnknown"),
                      });
                    }}
                  />
                )}
              </div>
            ) : (
              <button
                className={s.button}
                disabled={
                  busy ||
                  !session.ready ||
                  Boolean(offerId && (!offerReady || !selectedOffer))
                }
              >
                مراجعة الطلب قبل الإرسال
              </button>
            )}
          </form>
        </>
      )}
    </section>
  );
}
export function Orders({ producer = false }: { producer?: boolean }) {
  const session = useSession();
  const [orders, setOrders] = useState<Order[]>([]),
    [error, setError] = useState(""),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState<Draft | null>(null);
  const endpoint = producer ? "/api/producer/orders" : "/api/orders";
  async function load() {
    const result = await api<{ orders: Order[] }>(endpoint);
    setOrders(result.orders);
  }
  useEffect(() => {
    if (session.user)
      load()
        .catch((e) => setError(e.message))
        .finally(() => setLoaded(true));
  }, [session.user, endpoint]);
  useEffect(() => {
    if (!producer || !session.user) return;
    const reload = () => {
      load().catch(() => {});
    };
    window.addEventListener(ORDERS_CHANGED, reload);
    return () => window.removeEventListener(ORDERS_CHANGED, reload);
  }, [producer, session.user]);
  async function update(id: string, status: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    try {
      await api(endpoint, {
        method: "PATCH",
        body: JSON.stringify({ id, status }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function reorder(id: string) {
    setBusy(true);
    setError("");
    try {
      setDraft(await api<Draft>(`/api/orders/${id}/reorder`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      <h1>{producer ? "طلبات الأسرة المنتجة" : "طلباتي"}</h1>
      <Guard {...session} />
      <Message error={error} />
      {session.user && (
        <>
          <p className={s.muted}>
            آخر 200 طلب. الاتفاق والسداد خارج الموقع. قبول الأسرة المنتجة لا
            يعني دفع المبلغ.
          </p>
          {loaded && !orders.length && <p>لا توجد طلبات حتى الآن.</p>}
          {draft && (
            <div>
              <button
                type="button"
                className={s.button}
                onClick={() => setDraft(null)}
              >
                إغلاق المسودة
              </button>
              <p>
                مسودة جديدة: اختر تاريخًا جديدًا وراجع التفاصيل. لا يُعاد العرض
                أو السعر السابق تلقائيًا.
              </p>
              <p>
                <a href={`/products/${draft.productId}`}>
                  راجع المنتج والسعر الحالي قبل إرسال المسودة
                </a>
                . السعر النهائي بالاتفاق مع الأسرة المنتجة.
              </p>
              <OrderRequestForm
                key={draft.productId + JSON.stringify(draft)}
                {...draft}
                initialDraft={draft}
              />
            </div>
          )}
          {producer &&
            groups.map((group) => {
              const list = orders.filter((o) => group.match.includes(o.status));
              if (!list.length) return null;
              return (
                <section key={group.title} aria-label={group.title}>
                  <h2 className={s.groupTitle}>
                    {group.title} <span className={s.tag}>{list.length}</span>
                  </h2>
                  {list.map((order) => (
                    <ProducerOrder
                      key={order.id}
                      order={order}
                      busy={busy}
                      onUpdate={update}
                    />
                  ))}
                </section>
              );
            })}
          {!producer &&
            orders.map((order) => (
              <article
                className={s.card}
                key={order.id}
                style={{ overflowWrap: "anywhere" }}
              >
                <h2>{order.snapshot.productName}</h2>
                <p>
                  {order.snapshot.producerName} — {statuses[order.status]}
                </p>
                <p>
                  {meals[order.meal]}، {order.quantity} {order.snapshot.unit}{" "}
                  لكل يوم، {order.days} أيام
                </p>
                <p>
                  <bdi>{order.startDate}</bdi> إلى <bdi>{order.endDate}</bdi>
                </p>
                {order.snapshot.offer && (
                  <p>العرض عند الإرسال: {order.snapshot.offer.label}</p>
                )}
                <p>
                  السعر عند الإرسال:{" "}
                  {(order.snapshot.offer
                    ? order.snapshot.offer.price
                    : order.snapshot.price) === null
                    ? "بالاتفاق"
                    : `${order.snapshot.offer ? order.snapshot.offer.price : order.snapshot.price} ر.س للوحدة، قبل الاتفاق`}
                </p>
                {order.fulfillment && (
                  <p>طريقة الاستلام: {methods[order.fulfillment]}</p>
                )}
                {order.fulfillment === "pickup" &&
                  (order.pickupLocation ? (
                    <LocationLink
                      label="موقع التسليم"
                      location={order.pickupLocation}
                    />
                  ) : (
                    <p className={s.muted}>
                      {["declined", "cancelled"].includes(order.status)
                        ? ""
                        : [
                              "accepted",
                              "preparing",
                              "ready",
                              "completed",
                            ].includes(order.status)
                          ? "تواصل مع الأسرة لتحديد موقع التسليم."
                          : "يظهر موقع التسليم بعد قبول الأسرة طلبك."}
                    </p>
                  ))}
                {order.fulfillment === "delivery" && order.deliveryLocation && (
                  <LocationLink
                    label="موقع التوصيل"
                    location={order.deliveryLocation}
                  />
                )}
                {order.fulfillment === "delivery" && (
                  <CustomerCourier order={order} />
                )}
                {order.notes && <p>{order.notes}</p>}
                <div className={s.actions}>
                  <OrderChatButton
                    orderId={order.id}
                    label="مراسلة الأسرة المنتجة"
                    className={s.button}
                  />
                  <button
                    className={s.buttonSecondary}
                    disabled={busy}
                    onClick={() => reorder(order.id)}
                  >
                    إعداد طلب جديد من المنتج
                  </button>
                </div>
                {!["declined", "cancelled"].includes(order.status) && (
                  <RatingBox
                    kind="product"
                    target={order.productId}
                    title="تقييم المنتج"
                    compact
                  />
                )}
              </article>
            ))}
        </>
      )}
      {!producer && session.user && <DeleteAccountSection />}
    </AccountShell>
  );
}

function price(order: Order) {
  const value = order.snapshot.offer
    ? order.snapshot.offer.price
    : order.snapshot.price;
  return value === null ? "بالاتفاق" : `${value} ر.س للوحدة، قبل الاتفاق`;
}
function ProducerOrder({
  order,
  busy,
  onUpdate,
}: {
  order: Order;
  busy: boolean;
  onUpdate: (id: string, status: string, confirmText?: string) => void;
}) {
  const reached = stages.findIndex(([key]) => key === order.status);
  return (
    <article
      id={`order-${order.id}`}
      className={`${s.card} ${order.isNew ? s.cardNew : ""}`}
      style={{ overflowWrap: "anywhere" }}
    >
      <div className={s.orderHead}>
        <h3>{order.snapshot.productName}</h3>
        {order.isNew && <span className={s.tagNew}>جديد</span>}
      </div>
      <p className={s.orderStatus}>{producerStatus[order.status]}</p>
      {reached >= 0 && (
        <ol className={s.stepper} aria-label="مراحل تنفيذ الطلب">
          {stages.map(([key, label], i) => (
            <li
              key={key}
              className={i <= reached ? s.stepDone : undefined}
              aria-current={i === reached ? "step" : undefined}
            >
              {label}
            </li>
          ))}
        </ol>
      )}
      <dl className={s.orderFacts}>
        <div>
          <dt>العميل</dt>
          <dd>{order.name}</dd>
        </div>
        <div>
          <dt>الكمية</dt>
          <dd>
            {order.quantity} {order.snapshot.unit} لكل يوم، {order.days} أيام
          </dd>
        </div>
        <div>
          <dt>الوجبة</dt>
          <dd>{meals[order.meal]}</dd>
        </div>
        <div>
          <dt>المدة</dt>
          <dd>
            <bdi>{order.startDate}</bdi> إلى <bdi>{order.endDate}</bdi>
          </dd>
        </div>
        {order.snapshot.offer && (
          <div>
            <dt>العرض</dt>
            <dd>{order.snapshot.offer.label}</dd>
          </div>
        )}
        {order.fulfillment && (
          <div>
            <dt>طريقة الاستلام</dt>
            <dd>{methods[order.fulfillment]}</dd>
          </div>
        )}
        <div>
          <dt>السعر عند الإرسال</dt>
          <dd>{price(order)}</dd>
        </div>
      </dl>
      {order.customerId && (
        <OrderChatButton orderId={order.id} label="مراسلة صاحب الطلب" />
      )}
      {order.customerId && (
        <DirectoryButton target={{ customer: order.customerId }} />
      )}
      {order.customerId &&
        !["declined", "cancelled"].includes(order.status) && (
          <RatingBox
            kind="member"
            target={order.customerId}
            title="تقييم العميل"
            compact
          />
        )}
      {order.fulfillment === "delivery" && order.deliveryLocation && (
        <LocationLink
          label="موقع التوصيل للعميل"
          location={order.deliveryLocation}
        />
      )}
      {order.notes && (
        <p className={s.orderNotes}>ملاحظات العميل: {order.notes}</p>
      )}
      {order.fulfillment === "delivery" && <CourierAssign order={order} />}
      <div className={s.actions}>
        <a className={s.contact} href={`tel:${order.phone}`}>
          اتصال <bdi dir="ltr">{order.phone}</bdi>
        </a>
        <a
          className={s.contact}
          href={whatsapp(order.phone, order.snapshot.productName)}
          target="_blank"
          rel="noopener noreferrer"
        >
          واتساب
        </a>
      </div>
      {actions[order.status] && (
        <div className={s.actions}>
          {actions[order.status].map((a) => (
            <button
              type="button"
              key={a.to}
              className={a.primary ? s.button : s.buttonSecondary}
              disabled={busy}
              onClick={() => onUpdate(order.id, a.to, a.confirm)}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

type CourierOption = {
  userId: string;
  name: string;
  cityName: string;
  familyName?: string | null;
  cityPrice: number | null;
  centers: { name: string; price: number | null }[];
};
/**
 * العميل: مندوب توصيل طلبه (اسمه وجواله) إن وُجد. وإن لم تسند الأسرة مندوبًا ولم يتفق معها
 * على التوصيل، يختار من «تجمع المندوبين» مندوبًا عامًا بعد قبول طلبه وقبل اكتماله.
 */
function CustomerCourier({ order }: { order: Order }) {
  const open = ["accepted", "preparing", "ready"].includes(order.status);
  const canChoose =
    open &&
    order.courierStatus !== "delivered" &&
    (!order.courierName || order.courierByMe);
  if (!order.courierName && !open) return null;
  const phone = order.courierPhone?.replace(/^\+/, "");
  return (
    <div className={s.courierAssign}>
      {order.courierName ? (
        <p>
          <strong>مندوب التوصيل:</strong> {order.courierName}
          {order.courierByMe ? " (اخترته أنت)" : " (من الأسرة)"}
          {order.courierStatus === "delivered" ? " — تم التوصيل ✓" : ""}
          {phone && order.courierStatus !== "delivered" && (
            <>
              {" "}
              <a href={`tel:+${phone}`}>اتصال بالمندوب</a>
            </>
          )}
        </p>
      ) : null}
      {order.courierName ? (
        <OrderChatButton
          orderId={order.id}
          courier
          label="مراسلة المندوب"
          className={s.buttonSecondary}
        />
      ) : (
        <p className={s.muted}>
          لم يُحدَّد مندوب لتوصيل طلبك. اتفق مع الأسرة على التوصيل، أو اختر
          مندوبًا بنفسك.
        </p>
      )}
      {canChoose && (
        <a
          className={s.buttonSecondary}
          href={`/couriers?order=${encodeURIComponent(order.id)}`}
        >
          {order.courierName ? "تغيير المندوب" : "اختر مندوبًا للتوصيل"}
        </a>
      )}
    </div>
  );
}

/** مندوب اختاره العميل: الأسرة ترسل له موقع الاستلام (يصله مع موقع العميل). */
function CourierPickupForm({ order }: { order: Order }) {
  const [error, setError] = useState(""),
    [done, setDone] = useState(""),
    [sending, setSending] = useState(false);
  async function send(form: FormData) {
    setSending(true);
    setError("");
    try {
      await api("/api/producer/orders/courier", {
        method: "PATCH",
        body: JSON.stringify({
          orderId: order.id,
          pickupLocation: String(form.get("pickupLocation") ?? ""),
        }),
      });
      setDone("تم ✓ وصل موقع الاستلام للمندوب.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <form
      aria-label="موقع الاستلام للمندوب"
      onSubmit={(e) => {
        e.preventDefault();
        void send(new FormData(e.currentTarget));
      }}
    >
      <LocationInput
        name="pickupLocation"
        label="موقع الاستلام (موقع الأسرة)"
        hint="يصل لمندوب العميل مع موقع العميل للتوصيل."
        defaultValue={
          // «يُتفق عليه» نص بديل لا موقع: يبدأ الحقل بموقع الأسرة المحفوظ إن وُجد.
          order.courierPickup?.startsWith("الاستلام من «")
            ? order.familyPickup
            : (order.courierPickup ?? order.familyPickup)
        }
        required
      />
      <Message error={error} success={done} />
      <button type="submit" className={s.buttonSecondary} disabled={sending}>
        أرسل موقعك للمندوب
      </button>
    </form>
  );
}

/**
 * إسناد التوصيل لمندوب: يظهر المندوبون النشطون في تغطية الأسرة،
 * ويصل المندوب موقع الاستلام (موقع الأسرة) وموقع العميل للتوصيل.
 */
function CourierAssign({ order }: { order: Order }) {
  const [open, setOpen] = useState(false),
    [couriers, setCouriers] = useState<CourierOption[] | null>(null),
    [error, setError] = useState(""),
    [sending, setSending] = useState(false),
    [assigned, setAssigned] = useState(order.courierName ?? "");
  const canAssign =
    ["accepted", "preparing", "ready"].includes(order.status) &&
    order.courierStatus !== "delivered" &&
    !order.courierByCustomer;
  async function show() {
    setOpen(true);
    setError("");
    try {
      setCouriers(
        (await api<{ couriers: CourierOption[] }>("/api/couriers")).couriers,
      );
    } catch (e) {
      setCouriers([]);
      setError((e as Error).message);
    }
  }
  async function assign(form: FormData) {
    setSending(true);
    setError("");
    try {
      const result = await api<{ courierName: string }>(
        "/api/producer/orders/courier",
        {
          method: "PUT",
          body: JSON.stringify({
            orderId: order.id,
            courierUserId: String(form.get("courier") ?? ""),
            pickupLocation: String(form.get("pickupLocation") ?? ""),
          }),
        },
      );
      setAssigned(result.courierName);
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  const priceText = (v: number | null) =>
    v === null ? "حسب الاتفاق" : `${v} ر.س`;
  return (
    <div className={s.courierAssign}>
      {assigned && (
        <p>
          <strong>المندوب:</strong> {assigned}
          {order.courierByCustomer ? " (اختاره العميل، ويستلم منكم)" : ""}
          {order.courierStatus === "delivered" ? " — تم التوصيل ✓" : ""}
        </p>
      )}
      {order.courierStatus === "delivered" && order.courierUserId && (
        <RatingBox
          kind="courier"
          target={order.courierUserId}
          title="تقييم المندوب"
          compact
        />
      )}
      {order.courierByCustomer && order.courierStatus === "assigned" && (
        <CourierPickupForm order={order} />
      )}
      {canAssign && !open && (
        <button type="button" className={s.buttonSecondary} onClick={show}>
          {assigned ? "تغيير المندوب" : "إسناد التوصيل لمندوب"}
        </button>
      )}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void assign(new FormData(e.currentTarget));
          }}
        >
          {couriers === null && <p className={s.muted}>جارٍ التحميل…</p>}
          {couriers?.length === 0 && !error && (
            <p className={s.muted}>لا يوجد مندوب متاح في تغطيتك الآن.</p>
          )}
          {!!couriers?.length && (
            <fieldset className={s.courierChoices}>
              <legend>اختر المندوب</legend>
              {couriers.map((c) => (
                <label key={c.userId}>
                  <input
                    type="radio"
                    name="courier"
                    value={c.userId}
                    required
                    defaultChecked={c.userId === order.courierUserId}
                  />{" "}
                  {c.name}
                  {c.familyName && (
                    <span className={s.privateCourier}>مندوبك الخاص</span>
                  )}{" "}
                  — {c.cityName}، داخل المدينة: {priceText(c.cityPrice)}
                  {(c.centers ?? []).map((x) => (
                    <span key={x.name}>
                      ، {x.name}: {priceText(x.price)}
                    </span>
                  ))}
                </label>
              ))}
            </fieldset>
          )}
          {!!couriers?.length && (
            <LocationInput
              name="pickupLocation"
              label="موقع الاستلام (موقع الأسرة)"
              hint="يصل للمندوب مع موقع العميل للتوصيل."
              defaultValue={order.courierPickup ?? order.familyPickup}
              required
            />
          )}
          <Message error={error} />
          <div className={s.actions}>
            {!!couriers?.length && (
              <button type="submit" className={s.button} disabled={sending}>
                {sending ? "جارٍ الإسناد…" : "أسند الطلب"}
              </button>
            )}
            <button
              type="button"
              className={s.buttonSecondary}
              onClick={() => setOpen(false)}
            >
              إلغاء
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
