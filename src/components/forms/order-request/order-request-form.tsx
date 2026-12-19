"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  locationLabel,
  mapsLink,
  type SavedLocation,
} from "@/components/maps/my-location";
import { useTx } from "@/components/site-texts";
import { Message, api, s, useSession } from "../shared";
import { ChatButton } from "../chat";
import {
  buildOrder,
  type FulfillmentOptions,
  initialMethod,
  mealKeys,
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
import {
  type FamilyProduct,
  itemsMessage,
  type OrderItem,
  OrderItems,
  usePriceTexts,
} from "./order-items";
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
  familyProducts = [],
}: {
  /** منتجات الأسرة المتاحة: يضيف منها العميل إلى «طلب» بعدد لكل منتج (طلب المالك 2026-12-16). */
  familyProducts?: FamilyProduct[];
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
  const { tx, txb } = useTx();
  const priceTexts = usePriceTexts();
  const title = orderTitle(productName, producerName, {
    plain: txb("x.orders.title.plain"),
    withFamily: txb("x.orders.title.withFamily"),
  });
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
  // المنتج الذي دخل منه العميل أولًا، وما يضيفه من منتجات الأسرة نفسها.
  const [items, setItems] = useState<OrderItem[]>([
    { id: productId, qty: initialDraft?.quantity ?? 1 },
  ]);
  const catalog: FamilyProduct[] = familyProducts.some(
    (p) => p.id === productId,
  )
    ? familyProducts
    : [
        {
          id: productId,
          name: productName,
          unit: unit ?? "",
          price: price ?? null,
        },
        ...familyProducts,
      ];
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
      /** «طلب» بأكثر من منتج: كل منتج طلب مستقل للأسرة نفسها. */
      extra: OrderItem[];
    } | null>(null);
  // ملخص آخر مراجعة (وفيه جوال الزائر بعد تسجيله): يبقى للإيصال بعد الإرسال.
  const [sent, setSent] = useState<Summary | null>(null);
  useEffect(() => {
    if (review) setSent(review.summary);
  }, [review]);
  const attempt = useRef<{ payload: string; keys: string[] } | null>(null);
  // موقع العضو المؤكد في الطلب: يُرسل للأسرة في المحادثة بعد إرسال الطلب.
  const place = useRef<SavedLocation | null>(null);
  const onLocation = useCallback((l: SavedLocation | null) => {
    place.current = l;
  }, []);
  // الخطوة 1: مراجعة الطلب قبل الإرسال.
  function prepare(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (offerPending) {
      setError(txb("x.orders.form.offerPending"));
      return;
    }
    setError("");
    if (offered.length > 1 && !method) {
      setError(txb("x.orders.form.pickMethod"));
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
      periodTexts: {
        until: txb("x.orders.period.until"),
        one: txb("x.orders.period.one"),
        week: txb("x.orders.period.week"),
        month: txb("x.orders.period.month"),
        days: txb("x.orders.period.days"),
      },
    });
    const byId = new Map(catalog.map((p) => [p.id, p]));
    const chosen = kind === "order" ? items : [items[0]];
    setReview({
      ...next,
      summary: {
        ...next.summary,
        items:
          kind === "order"
            ? chosen.map((i) => ({
                name: byId.get(i.id)?.name ?? productName,
                quantity: i.qty,
                unit: byId.get(i.id)?.unit ?? "",
                price: byId.get(i.id)?.price ?? null,
              }))
            : undefined,
      },
      extra: kind === "order" ? items.slice(1) : [],
    });
  }
  // الخطوة 2: تأكيد الإرسال. مفتاح الطلب يمنع تكراره إن أُعيد الضغط بالبيانات نفسها.
  async function submit() {
    if (!review) return;
    setError("");
    setBusy(true);
    // كل منتج طلب مستقل؛ لكل منها مفتاح ثابت يمنع تكراره إن أُعيد الضغط بالبيانات نفسها.
    const all = [
      review.payload,
      ...review.extra.map((i) => {
        const { offerId: _offer, ...rest } = review.payload;
        return { ...rest, productId: i.id, quantity: i.qty };
      }),
    ];
    const encoded = JSON.stringify(all);
    if (attempt.current?.payload !== encoded)
      attempt.current = {
        payload: encoded,
        keys: all.map(() => crypto.randomUUID()),
      };
    try {
      let first = "";
      for (const [n, body] of all.entries()) {
        const result = await api<{ id: string }>("/api/orders", {
          method: "POST",
          saved: "toast.orderSent",
          body: JSON.stringify({
            ...body,
            requestKey: attempt.current.keys[n],
          }),
        });
        first ||= result.id;
      }
      setReceipt(first);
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
      aria-label={txb("x.orders.form.aria")}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      {/* «وجبة … من أسرة …» في الطلب والاشتراك (طلب المالك 2026-12-16). */}
      <h2>{title}</h2>
      {notCookingToday && (
        <p role="status" className={s.notice}>
          {tx("x.orders.form.notCooking")}
        </p>
      )}
      <p className={s.notice}>{tx("x.orders.form.intro")}</p>
      {offerId && !offerReady && (
        <p role="status">{tx("x.orders.form.offerChecking")}</p>
      )}
      {selectedOffer && (
        <div className={s.notice}>
          <h3>{selectedOffer.title}</h3>
          <p>
            {tx("x.orders.form.offerPrice", {
              price:
                selectedOffer.price === null
                  ? txb("x.orders.priceAgreed")
                  : txb("x.orders.sar", { amount: selectedOffer.price }),
            })}
          </p>
          <p>
            {tx("x.orders.form.offerTerms", { terms: selectedOffer.terms })}
          </p>
          <p>{tx("x.orders.form.offerNote")}</p>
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
        <p role="status">{tx("x.orders.form.sessionChecking")}</p>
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
            <div
              className="order-kind"
              role="group"
              aria-label={txb("x.orders.form.kindLabel")}
            >
              <button
                type="button"
                aria-pressed={kind === "order"}
                onClick={() => pickKind("order")}
              >
                {txb("x.orders.form.kindOrder")}
              </button>
              <button
                type="button"
                aria-pressed={kind === "subscription"}
                onClick={() => pickKind("subscription")}
              >
                {txb("x.orders.form.kindSubscription")}
              </button>
            </div>
            <div className="order-rows">
              {session.user && (
                <label className={s.field}>
                  {txb("x.orders.form.phone")}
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
              {kind === "order" ? (
                <>
                  <OrderItems
                    producerSlug={producerSlug}
                    products={catalog}
                    items={items}
                    onChange={setItems}
                  />
                  <input type="hidden" name="quantity" value={items[0].qty} />
                </>
              ) : (
                <label className={s.field}>
                  {txb("x.orders.form.qtyPerDay")}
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
              )}
              {/* الوجبة في الاشتراك (إلزامية)، وفي العرض بوجبته الثابتة (طلب المالك 2026-12-16). */}
              {(kind === "subscription" || selectedOffer) && (
                <label className={s.field}>
                  {txb("x.orders.form.meal")}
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
                      {txb("x.orders.form.mealPick")}
                    </option>
                    {Object.entries(mealKeys).map(([key, label]) => (
                      <option key={key} value={key}>
                        {txb(label)}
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
              {txb("x.orders.form.notes")}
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
              <>
                <button
                  className={s.button}
                  disabled={busy || !session.ready || offerPending}
                >
                  {txb("x.orders.form.review")}
                </button>
                {/* نقل المنتجات المختارة للمحادثة لإكمال الاتفاق أو للاستفسار (طلب المالك 2026-12-16). */}
                {kind === "order" && producerSlug && (
                  <ChatButton
                    producerSlug={producerSlug}
                    className={s.buttonSecondary}
                    label={txb("x.orders.form.sendToChat")}
                    // للزائر زر «سجّل لمراسلة الأسرة» تحت الصورة يكفي، فلا يتكرر هنا.
                    hideForGuest
                    text={() =>
                      itemsMessage(catalog, items, producerName, {
                        start: txb("msg.items.start"),
                        total: txb("msg.items.total"),
                        end: txb("msg.items.end"),
                        price: priceTexts,
                      })
                    }
                  />
                )}
              </>
            )}
          </form>
        </>
      )}
    </section>
  );
}
