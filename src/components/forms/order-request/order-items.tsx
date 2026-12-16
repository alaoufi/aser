"use client";
import { ChatButton } from "../chat";
import { priceQuestion } from "./order-logic";
import { useTx } from "@/components/site-texts";

const priceLabel = (price: number | null) =>
  price === null
    ? "السعر بالاتفاق"
    : `${new Intl.NumberFormat("ar-SA-u-nu-latn").format(price)} ر.س`;

export type FamilyProduct = {
  id: string;
  name: string;
  unit: string;
  price: number | null;
};
export type OrderItem = { id: string; qty: number };

/**
 * منتجات «طلب» (طلب المالك 2026-12-16): المنتج الذي دخل منه العميل أولًا، ويضيف من منتجات الأسرة
 * نفسها ما يشاء، ولكل منتج عدده. كل منتج يُرسل طلبًا للأسرة، وتصل كلها معًا.
 */
export function OrderItems({
  products,
  items,
  onChange,
  producerSlug,
}: {
  producerSlug?: string;
  products: FamilyProduct[];
  items: OrderItem[];
  onChange: (items: OrderItem[]) => void;
}) {
  const { txb } = useTx();
  const byId = new Map(products.map((p) => [p.id, p]));
  const rest = products.filter((p) => !items.some((i) => i.id === p.id));
  const setQty = (id: string, qty: number) =>
    onChange(
      items.map((i) =>
        i.id === id ? { ...i, qty: Math.max(1, Math.min(1000, qty)) } : i,
      ),
    );
  return (
    <fieldset className="order-items" aria-label="المنتجات">
      <legend>المنتجات</legend>
      <ul>
        {items.map((i, n) => {
          const p = byId.get(i.id);
          if (!p) return null;
          return (
            <li key={i.id}>
              <span className="order-item-name">
                <strong>{p.name}</strong>
              </span>
              <span className="order-item-cost">
                {p.price === null && producerSlug ? (
                  <ChatButton
                    producerSlug={producerSlug}
                    className="order-item-price price-ask"
                    label={txb("msg.priceAsk")}
                    text={priceQuestion(p.name, txb("msg.priceQuestion"))}
                  />
                ) : (
                  // السعر يتحدث مع العدد (طلب المالك 2026-12-16): مجموع المنتج، وتحته سعر الوحدة.
                  <small className="order-item-price">
                    {p.price === null
                      ? priceLabel(null)
                      : i.qty > 1
                        ? `${priceLabel(p.price * i.qty)} (${priceLabel(p.price)} × ${i.qty})`
                        : `${priceLabel(p.price)} / ${p.unit}`}
                  </small>
                )}
              </span>
              <span className="order-item-qty">
                <button
                  type="button"
                  aria-label={`إنقاص عدد ${p.name}`}
                  onClick={() => setQty(i.id, i.qty - 1)}
                  disabled={i.qty <= 1}
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  inputMode="numeric"
                  aria-label={`عدد ${p.name}`}
                  value={i.qty}
                  onChange={(e) => setQty(i.id, Number(e.target.value) || 1)}
                />
                <button
                  type="button"
                  aria-label={`زيادة عدد ${p.name}`}
                  onClick={() => setQty(i.id, i.qty + 1)}
                >
                  +
                </button>
              </span>
              {n > 0 && (
                <button
                  type="button"
                  className="order-item-remove"
                  aria-label={`حذف ${p.name} من الطلب`}
                  onClick={() => onChange(items.filter((x) => x.id !== i.id))}
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {items.length > 1 && (
        <p className="order-items-total" data-testid="order-total">
          الإجمالي <strong>{totalLabel(itemsTotal(products, items))}</strong>
        </p>
      )}
      {rest.length > 0 && (
        <label className="order-item-add">
          <span className="sr-only">أضف منتجًا آخر من الأسرة</span>
          <select
            value=""
            onChange={(e) =>
              e.target.value &&
              onChange([...items, { id: e.target.value, qty: 1 }])
            }
          >
            <option value="">➕ أضف منتجًا آخر من الأسرة</option>
            {rest.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </fieldset>
  );
}

/** إجمالي المنتجات بأسعارها، وهل فيها منتج سعره بالاتفاق (طلب المالك 2026-12-16). */
export function itemsTotal(products: FamilyProduct[], items: OrderItem[]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  let sum = 0;
  let agreed = false;
  for (const i of items) {
    const price = byId.get(i.id)?.price;
    if (price == null) agreed = true;
    else sum += price * i.qty;
  }
  return { sum, agreed };
}
export const totalLabel = ({ sum, agreed }: { sum: number; agreed: boolean }) =>
  `${new Intl.NumberFormat("ar-SA-u-nu-latn").format(sum)} ر.س${agreed ? " + ما سعره بالاتفاق" : ""}`;

/** رسالة المحادثة بالمنتجات المختارة للاستفسار وإكمال الاتفاق. */
export function itemsMessage(
  products: FamilyProduct[],
  items: OrderItem[],
  family: string | undefined,
  t: { start: string; total: string; end: string },
) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = items
    .map((i) => {
      const p = byId.get(i.id);
      return (
        p &&
        `• ${p.name} × ${i.qty}${p.price != null ? ` (${priceLabel(p.price)})` : ""}`
      );
    })
    .filter(Boolean);
  const total =
    items.length > 1
      ? `\n${t.total.replace("{total}", totalLabel(itemsTotal(products, items)))}`
      : "";
  return `${t.start.replace("{family}", family ? ` ${family}` : "")}\n${lines.join("\n")}${total}\n${t.end}`;
}
