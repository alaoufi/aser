"use client";
import { SITE_URL } from "@/lib/seo";
import { useTx } from "@/components/site-texts";
import { s } from "../shared";
import { mealKeys, methodKeys, orderTitle, type Summary } from "./order-logic";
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
  const { tx, txb } = useTx();
  const unitPrice = offer ? offer.price : price;
  return (
    <dl className={s.orderFacts}>
      <div>
        <dt>{tx("x.orders.summary.order")}</dt>
        <dd>
          {orderTitle(productName, producerName, {
            plain: txb("x.orders.title.plain"),
            withFamily: txb("x.orders.title.withFamily"),
          })}
        </dd>
      </div>
      {offer && (
        <div>
          <dt>{tx("x.orders.summary.offer")}</dt>
          <dd>{offer.title}</dd>
        </div>
      )}
      {x.items?.length ? (
        <div>
          <dt>{tx("x.orders.summary.products")}</dt>
          <dd>
            {x.items.map((i) => (
              <span key={i.name} className="order-summary-item">
                {i.name} × {i.quantity}
                {i.price != null && (
                  <b className="order-item-price">
                    {" "}
                    — {txb("x.orders.sar", { amount: i.price * i.quantity })}
                  </b>
                )}
              </span>
            ))}
          </dd>
        </div>
      ) : null}
      {x.items && x.items.length > 1 ? (
        <div className="order-summary-total">
          <dt>{tx("x.orders.summary.total")}</dt>
          <dd>
            <strong>
              {txb(
                x.items.some((i) => i.price == null)
                  ? "x.orders.totalWithAgreed"
                  : "x.orders.sar",
                {
                  amount: x.items.reduce(
                    (n, i) => n + (i.price ?? 0) * i.quantity,
                    0,
                  ),
                },
              )}
            </strong>
          </dd>
        </div>
      ) : null}
      {x.items?.length ? null : (
        <div>
          <dt>{tx("x.orders.summary.qtyPerDay")}</dt>
          <dd>
            {x.quantity} {unit ?? ""}
          </dd>
        </div>
      )}
      {x.meal && (
        <div>
          <dt>{tx("x.orders.summary.meal")}</dt>
          <dd>{mealKeys[x.meal] ? txb(mealKeys[x.meal]) : x.meal}</dd>
        </div>
      )}
      <div>
        <dt>{tx("x.orders.summary.from")}</dt>
        <dd>
          <bdi>{x.startDate}</bdi>
        </dd>
      </div>
      <div>
        <dt>{tx("x.orders.summary.period")}</dt>
        <dd>{x.period}</dd>
      </div>
      <div>
        <dt>{tx("x.orders.summary.price")}</dt>
        <dd>
          {unitPrice == null
            ? txb("x.orders.summary.priceAgreed")
            : txb("x.orders.unitPrice", { price: unitPrice })}
        </dd>
      </div>
      {shipping && (
        <div>
          <dt>{tx("x.orders.summary.shipping")}</dt>
          <dd>
            {shipping.label}:{" "}
            {shipping.fee === null
              ? txb("x.orders.summary.shippingAgreed")
              : txb("x.orders.summary.shippingFee", { fee: shipping.fee })}
          </dd>
        </div>
      )}
      {x.fulfillment && (
        <div>
          <dt>{tx("x.orders.summary.method")}</dt>
          <dd>
            {methodKeys[x.fulfillment] && txb(methodKeys[x.fulfillment])}
            {x.fulfillment === "pickup"
              ? ` ${txb("x.orders.summary.pickupNote")}`
              : x.deliveryLocation
                ? ` ${txb("x.orders.summary.deliveryTo", {
                    place: `${x.deliveryArea ? `${x.deliveryArea} — ` : ""}${x.deliveryLocation}`,
                  })}`
                : ""}
          </dd>
        </div>
      )}
      <div>
        <dt>{tx("x.orders.summary.name")}</dt>
        <dd>
          {x.name} — <bdi dir="ltr">{x.phone}</bdi>
        </dd>
      </div>
      {x.notes && (
        <div>
          <dt>{tx("x.orders.summary.notes")}</dt>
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
          {txb("x.orders.contact.call")}
        </a>
      )}
      {whatsapp && (
        <a
          className={s.contact}
          href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(
            `${txb("wa.orderSent", { name: productName })}${receipt ? ` ${txb("wa.orderNo", { no: receipt.slice(0, 8) })}` : ""}\n${SITE_URL}`,
          )}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {txb("x.orders.contact.whatsapp")}
        </a>
      )}
    </div>
  );
}
