"use client";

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
}: {
  products: FamilyProduct[];
  items: OrderItem[];
  onChange: (items: OrderItem[]) => void;
}) {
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
                <small>
                  {priceLabel(p.price)}
                  {p.price !== null && ` / ${p.unit}`}
                </small>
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

/** رسالة المحادثة بالمنتجات المختارة للاستفسار وإكمال الاتفاق. */
export function itemsMessage(
  products: FamilyProduct[],
  items: OrderItem[],
  family?: string,
) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = items
    .map((i) => byId.get(i.id) && `• ${byId.get(i.id)!.name} × ${i.qty}`)
    .filter(Boolean);
  return `السلام عليكم${family ? ` ${family}` : ""}، أرغب في طلب:\n${lines.join("\n")}\nأودّ الاستفسار وإكمال الاتفاق هنا.`;
}
