"use client";
import { SITE_URL } from "@/lib/seo";
import { useTx } from "@/components/site-texts";
import { s } from "../shared";
import { meals, methods, orderTitle, type Summary } from "./order-logic";
import type { SelectedOffer } from "./use-order-offer";

/** ملخص الطلب كما في المراجعة والإيصال. */
export function OrderSummary({
  x,
  productName,
  producerName,
  offer,
  unit,
  price,
  shipping,
}: {
  x: Summary;
  productName: string;
  producerName?: string;
  offer: SelectedOffer | null;
  unit?: string;
  price?: number | null;
  shipping?: { label: string; fee: number | null };
}) {
  const unitPrice = offer ? offer.price : price;
  return (
    <dl className={s.orderFacts}>
      <div>
        <dt>الطلب</dt>
        <dd>{orderTitle(productName, producerName)}</dd>
      </div>
      {offer && (
        <div>
          <dt>العرض</dt>
          <dd>{offer.title}</dd>
        </div>
      )}
      {x.items?.length ? (
        <div>
          <dt>المنتجات</dt>
          <dd>
            {x.items.map((i) => (
              <span key={i.name} className="order-summary-item">
                {i.name} × {i.quantity}
                {i.price != null && (
                  <b className="order-item-price">
                    {" "}
                    — {i.price * i.quantity} ر.س
                  </b>
                )}
              </span>
            ))}
          </dd>
        </div>
      ) : null}
      {x.items && x.items.length > 1 ? (
        <div className="order-summary-total">
          <dt>الإجمالي</dt>
          <dd>
            <strong>
              {x.items.reduce((n, i) => n + (i.price ?? 0) * i.quantity, 0)} ر.س
              {x.items.some((i) => i.price == null) && " + ما سعره بالاتفاق"}
            </strong>
          </dd>
        </div>
      ) : null}
      {x.items?.length ? null : (
        <div>
          <dt>الكمية لكل يوم</dt>
          <dd>
            {x.quantity} {unit ?? ""}
          </dd>
        </div>
      )}
      {x.meal && (
        <div>
          <dt>الوجبة</dt>
          <dd>{meals[x.meal] ?? x.meal}</dd>
        </div>
      )}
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
          {unitPrice == null
            ? "بالاتفاق مع الأسرة المنتجة"
            : `${unitPrice} ر.س للوحدة، قبل الاتفاق`}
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
}

/** الاتصال بالأسرة وواتسابها، مع رقم الطلب في الرسالة بعد إرساله. */
export function FamilyContact({
  phone,
  whatsapp,
  productName,
  receipt,
}: {
  phone?: string;
  whatsapp?: string;
  productName: string;
  receipt: string;
}) {
  const { txb } = useTx();
  return (
    <div className={s.actions}>
      {phone && (
        <a className={s.contact} href={`tel:+${phone}`}>
          اتصال بالأسرة المنتجة
        </a>
      )}
      {whatsapp && (
        <a
          className={s.contact}
          href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
            `${txb("wa.orderSent", { name: productName })}${receipt ? txb("wa.orderNo", { no: receipt.slice(0, 8) }) : ""}\n${SITE_URL}`,
          )}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          واتساب الأسرة المنتجة
        </a>
      )}
    </div>
  );
}
