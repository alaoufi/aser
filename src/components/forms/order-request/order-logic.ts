/**
 * حسابات نموذج الطلب بلا واجهة (المرحلة 2 من جودة الكود، 2026-12-09): طرق الاستلام، وأقرب تاريخ بداية،
 * وحكم نطاق التوصيل، وتجهيز الطلب للمراجعة. منفصلة عن المكوّن لتُختبر وحدها.
 */
/** عنوان الطلب والاشتراك: «وجبة … من أسرة …» (طلب المالك 2026-12-16). */
export const orderTitle = (product: string, family?: string) =>
  `وجبة ${product}${family ? ` من أسرة ${family.replace(/^أسرة\s+/, "")}` : ""}`;

/** رسالة الاستفسار عن سعر منتج سعره بالاتفاق (طلب المالك 2026-12-16). */
export const priceQuestion = (name: string, template?: string) =>
  (template || "السلام عليكم، أستفسر عن سعر منتج «{name}».").replace(
    "{name}",
    name,
  );

export const meals: Record<string, string> = {
  breakfast: "فطور",
  lunch: "غداء",
  dinner: "عشاء",
  occasion: "مناسبة",
};
export const methods: Record<string, string> = {
  pickup: "تسليم مباشر",
  delivery: "توصيل",
};
export type FulfillmentOptions = {
  pickup: boolean;
  delivery: boolean;
  deliveryScope?: string | null;
};
export type Method = "pickup" | "delivery";
export function offeredMethods(o?: FulfillmentOptions) {
  if (!o) return [] as Method[];
  return [
    ...(o.pickup ? (["pickup"] as const) : []),
    ...(o.delivery || o.deliveryScope === "kingdom"
      ? (["delivery"] as const)
      : []),
  ];
}
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
/** أقرب تاريخ بداية: اليوم، أو الغد إن لم يكن هناك طبخ اليوم. */
export function minStartDate(notCookingToday: boolean, now = today()) {
  return notCookingToday
    ? new Date(new Date(now + "T00:00:00Z").getTime() + 86400000)
        .toISOString()
        .slice(0, 10)
    : now;
}
/** طريقة الاستلام المختارة أولًا: ما في المسودة إن كانت متاحة، أو الوحيدة المتاحة. */
export function initialMethod(offered: Method[], draft?: string | null) {
  return draft && offered.includes(draft as Method)
    ? draft
    : offered.length === 1
      ? offered[0]
      : "";
}

/**
 * حكم نطاق التوصيل (قرارا المالك 2026-12-07 و2026-12-08):
 * - «غير موجودة» في القائمة = خارج النطاق.
 * - دبوس العميل خارج مناطق الخريطة = خارج، إلا إن اختار منطقة من القائمة.
 * - لا خريطة، والموقع في منطقة إدارية لا نطاق للأسرة فيها، ولم يختر بنفسه = خارج.
 * - داخل: الدبوس في مناطق الخريطة، أو موقع موثّق مع منطقة مختارة من القائمة.
 */
export function coverageVerdict(c: {
  method: string;
  askArea: boolean;
  area: string;
  areaPicked: boolean;
  hasZones: boolean;
  hasCoords: boolean;
  detectedRegion: string | null;
  regionAreaCount: number;
  zoneStatus: "inside" | "outside" | null;
}) {
  const chosenListArea = c.askArea && c.area !== "" && c.area !== "other";
  const regionOutside =
    c.askArea &&
    !c.hasZones &&
    !c.areaPicked &&
    Boolean(c.detectedRegion) &&
    c.regionAreaCount === 0;
  const zoneOutside =
    c.method === "delivery" && c.zoneStatus === "outside" && !chosenListArea;
  const outside =
    (c.askArea && c.area === "other") || zoneOutside || regionOutside;
  const inside =
    c.method === "delivery" &&
    !outside &&
    (c.zoneStatus === "inside" || (c.hasCoords && chosenListArea));
  return { inside, outside };
}

export type Summary = {
  /** منتجات «طلب» بأعدادها (أكثر من منتج من الأسرة نفسها). */
  items?: {
    name: string;
    quantity: number;
    unit: string;
    price: number | null;
  }[];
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
export function periodLabel(payload: Record<string, unknown>) {
  if (payload.endDate) return `حتى ${payload.endDate}`;
  const days = Number(payload.days);
  if (days === 1) return "يوم واحد";
  if (days === 7) return "أسبوع (7 أيام)";
  if (days === 30) return "شهر (30 يومًا)";
  return `${days} أيام`;
}
/** طريقة تحديد المدة في النموذج. */
export type PeriodMode = "days" | "endDate" | "week" | "month" | string;

/** يجهّز الطلب من حقول النموذج: ما يُرسل للخادم، وملخص المراجعة. */
export function buildOrder(
  form: { get(name: string): FormDataEntryValue | null },
  c: {
    productId: string;
    offerId?: string;
    offerMeal?: string;
    mode: PeriodMode;
    method: string;
    askArea: boolean;
    area: string;
    deliveryAreas: { id: string; label: string }[];
    /** اسم الحساب للملخص (الخانة محذوفة). */
    name?: string;
  },
) {
  const payload = {
    productId: c.productId,
    ...(c.offerId ? { offerId: c.offerId } : {}),
    // الاسم من الحساب على الخادم (لا خانة اسم، 2026-12-16).
    ...(form.get("name") ? { name: form.get("name") } : {}),
    phone: form.get("phone"),
    quantity: Number(form.get("quantity")),
    // الوجبة في الاشتراك فقط، أو وجبة العرض.
    ...((c.offerMeal ?? form.get("meal"))
      ? { meal: c.offerMeal ?? form.get("meal") }
      : {}),
    startDate: form.get("startDate"),
    ...(c.mode === "endDate"
      ? { endDate: form.get("endDate") }
      : {
          days:
            c.mode === "month"
              ? 30
              : c.mode === "week"
                ? 7
                : Number(form.get("days")),
        }),
    notes: form.get("notes"),
    ...(c.method ? { fulfillment: c.method } : {}),
    ...(c.method === "delivery"
      ? { deliveryLocation: String(form.get("deliveryLocation") ?? "") }
      : {}),
    ...(c.askArea && c.area ? { deliveryArea: c.area } : {}),
  };
  const summary: Summary = {
    name: String(payload.name ?? c.name ?? ""),
    phone: String(payload.phone ?? ""),
    quantity: Number(payload.quantity),
    meal: String(payload.meal ?? ""),
    startDate: String(payload.startDate ?? ""),
    period: periodLabel(payload),
    notes: String(payload.notes ?? ""),
    fulfillment: c.method || undefined,
    deliveryLocation:
      c.method === "delivery"
        ? String(form.get("deliveryLocation") ?? "")
        : undefined,
    deliveryArea: c.askArea
      ? c.deliveryAreas.find((a) => a.id === c.area)?.label
      : undefined,
  };
  return { payload: payload as Record<string, unknown>, summary };
}
