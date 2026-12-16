"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  locationLabel,
  mapsLink,
  type SavedLocation,
} from "@/components/maps/my-location";
import { useTx } from "@/components/site-texts";
import { Message, api, s, useSession } from "../shared";
import {
  buildOrder,
  type FulfillmentOptions,
  initialMethod,
  meals,
  minStartDate,
  orderTitle,
  offeredMethods,
  type PeriodMode,
  type Summary,
} from "./order-logic";
import {
  FulfillmentFields,
  OutsideApology,
  PeriodFields,
} from "./order-fields";
import { OrderReceipt } from "./order-receipt";
import { OrderReview, OrderSignup } from "./order-review";
import { FamilyContact, OrderSummary } from "./order-summary";
import { useDeliveryCoverage } from "./use-delivery-coverage";
import { useOrderOffer } from "./use-order-offer";

/** مسودة طلب محفوظة (من الرابط أو من طلب سابق) تملأ النموذج. */
export type Draft = {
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

/**
 * نموذج طلب المنتج في صفحته: الكتابة، ثم المراجعة (وتسجيل ميسّر للزائر)، ثم الإرسال والإيصال.
 * الأجزاء في هذا المجلد: الحسابات (order-logic)، والعرض (use-order-offer)، ونطاق التوصيل
 * (use-delivery-coverage)، والحقول والمراجعة والإيصال.
 */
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
  const { txb } = useTx();
  const minStart = minStartDate(notCookingToday);
  const [mode, setMode] = useState<PeriodMode>("days");
  // «طلب» أو «اشتراك» (طلب المالك 2026-12-15): الطلب ليوم واحد بحقوله فقط، والاشتراك يُظهر خيارات المدة.
  const [kind, setKind] = useState<"order" | "subscription">(
    (initialDraft?.days ?? 1) > 1 ? "subscription" : "order",
  );
  const pickKind = (k: "order" | "subscription") => {
    setKind(k);
    setMode(k === "order" ? "days" : "week");
  };
  const options = fulfillmentOptions ?? initialDraft?.fulfillmentOptions;
  const offered = offeredMethods(options);
  const [method, setMethod] = useState<string>(() =>
    initialMethod(offered, initialDraft?.fulfillment),
  );
  const coverage = useDeliveryCoverage({
    method,
    options,
    deliveryAreas,
    hasZones,
    producerSlug,
  });
  const { selectedOffer, offerReady, offerError } = useOrderOffer(
    offerId,
    productId,
    { ready: session.ready, userId: session.user?.id },
  );
  const offerPending = Boolean(offerId && (!offerReady || !selectedOffer));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [receipt, setReceipt] = useState(""),
    [review, setReview] = useState<{
      payload: Record<string, unknown>;
      summary: Summary;
    } | null>(null);
  // ملخص آخر مراجعة (وفيه جوال الزائر بعد تسجيله): يبقى للإيصال بعد الإرسال.
  const [sent, setSent] = useState<Summary | null>(null);
  useEffect(() => {
    if (review) setSent(review.summary);
  }, [review]);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  // موقع العضو المؤكد في الطلب: يُرسل للأسرة في المحادثة بعد إرسال الطلب.
  const place = useRef<SavedLocation | null>(null);
  const onLocation = useCallback((l: SavedLocation | null) => {
    place.current = l;
  }, []);
  // الخطوة 1: مراجعة الطلب قبل الإرسال.
  function prepare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (offerPending) {
      setError("لا يمكن إرسال الطلب قبل التحقق من إتاحة العرض");
      return;
    }
    setError("");
    if (offered.length > 1 && !method) {
      setError("اختر طريقة الاستلام: تسليم مباشر أو توصيل.");
      return;
    }
    const next = buildOrder(new FormData(event.currentTarget), {
      productId,
      offerId,
      offerMeal: selectedOffer?.meal,
      mode,
      method,
      askArea: coverage.askArea,
      area: coverage.area,
      deliveryAreas,
      name: session.user?.name,
    });
    setReview(next);
  }
  // الخطوة 2: تأكيد الإرسال. مفتاح الطلب يمنع تكراره إن أُعيد الضغط بالبيانات نفسها.
  async function submit() {
    if (!review) return;
    setError("");
    setBusy(true);
    const encoded = JSON.stringify(review.payload);
    if (attempt.current?.payload !== encoded)
      attempt.current = { payload: encoded, key: crypto.randomUUID() };
    try {
      const result = await api<{ id: string }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          ...review.payload,
          requestKey: attempt.current.key,
        }),
      });
      setReceipt(result.id);
      if (review.payload.fulfillment === "delivery" && place.current)
        sendPlaceToChat(place.current);
      setReview(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  /** الموقع المؤكد في محادثة الأسرة (قرار المالك 2026-12-14)؛ تعذّره لا يوقف الطلب. */
  async function sendPlaceToChat(l: SavedLocation) {
    if (!producerSlug) return;
    try {
      const c = await api<{ id: string }>("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ producer: producerSlug }),
      });
      await api(`/api/conversations/${encodeURIComponent(c.id)}`, {
        method: "POST",
        body: JSON.stringify({
          body: txb("myloc.message", {
            place: locationLabel(l),
            link: mapsLink(l),
          }),
        }),
      });
    } catch {}
  }
  const summaryOf = (x: Summary) => (
    <OrderSummary
      x={x}
      productName={productName}
      producerName={producerName}
      offer={selectedOffer}
      unit={unit}
      price={price}
      shipping={shipping}
    />
  );
  return (
    <section
      className={s.card}
      aria-label="طلب المنتج"
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      {/* «وجبة … من أسرة …» في الطلب والاشتراك (طلب المالك 2026-12-16). */}
      <h2>{orderTitle(productName, producerName)}</h2>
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
        <OrderReceipt
          id={receipt}
          summary={sent && summaryOf(sent)}
          contact={
            (contactPhone || contactWhatsapp) && (
              <FamilyContact
                phone={contactPhone}
                whatsapp={contactWhatsapp}
                productName={productName}
                receipt={receipt}
              />
            )
          }
          signedIn={Boolean(session.user)}
          producerSlug={producerSlug}
        />
      ) : !session.ready ? (
        <p role="status">جارٍ التحقق من الدخول…</p>
      ) : (
        <>
          {review && !session.user && (
            <OrderSignup
              name={review.summary.name}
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
              onBack={() => setReview(null)}
            />
          )}
          {review && session.user && (
            <OrderReview
              summary={summaryOf(review.summary)}
              busy={busy}
              onConfirm={submit}
              onEdit={() => setReview(null)}
            />
          )}
          <form
            className={`${s.form} order-compact`}
            onSubmit={prepare}
            hidden={Boolean(review)}
          >
            <div className="order-kind" role="group" aria-label="نوع الطلب">
              <button
                type="button"
                aria-pressed={kind === "order"}
                onClick={() => pickKind("order")}
              >
                🧺 طلب
              </button>
              <button
                type="button"
                aria-pressed={kind === "subscription"}
                onClick={() => pickKind("subscription")}
              >
                📅 اشتراك
              </button>
            </div>
            <div className="order-rows">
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
                {kind === "order" ? "الكمية" : "الكمية لكل يوم"}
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
              {/* الوجبة في الاشتراك (إلزامية)، وفي العرض بوجبته الثابتة (طلب المالك 2026-12-16). */}
              {(kind === "subscription" || selectedOffer) && (
                <label className={s.field}>
                  الوجبة
                  <select
                    name="meal"
                    required
                    key={selectedOffer?.id ?? "no-offer"}
                    disabled={Boolean(selectedOffer)}
                    defaultValue={
                      selectedOffer?.meal ?? initialDraft?.meal ?? ""
                    }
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
              )}
              <PeriodFields
                minStart={minStart}
                defaultDays={initialDraft?.days}
                mode={mode}
                onMode={setMode}
                single={kind === "order"}
              />
            </div>
            <FulfillmentFields
              member={Boolean(session.user)}
              onLocation={onLocation}
              offered={offered}
              method={method}
              onMethod={setMethod}
              coverage={coverage}
              deliveryAreas={deliveryAreas}
              defaultLocation={initialDraft?.deliveryLocation}
            />
            <label className={s.field}>
              ملاحظات
              <textarea
                name="notes"
                maxLength={2000}
                defaultValue={initialDraft?.notes}
              />
            </label>
            {coverage.outside ? (
              <OutsideApology
                productName={productName}
                producerName={producerName}
                producerSlug={producerSlug}
              />
            ) : (
              <button
                className={s.button}
                disabled={busy || !session.ready || offerPending}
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
