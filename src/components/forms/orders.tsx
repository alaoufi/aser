"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { SITE_URL } from "@/lib/seo";
import { useEffect, useState } from "react";
import { ORDERS_CHANGED } from "@/components/public/order-alert";
import { mealKeys, methodKeys } from "./order-request/order-logic";
import {
  type Draft,
  OrderRequestForm,
} from "./order-request/order-request-form";
import { LocationInput, LocationLink } from "./location-share";
import { RatingBox } from "./rating-box";
import { OrderChatButton } from "./chat";
import { DirectoryButton } from "./directory";
import { DeleteAccountSection } from "./delete-account";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
type Txb = ReturnType<typeof useTx>["txb"];
/** نص مفتاح من خريطة مفاتيح «نصوص الموقع»، وبلا نص إن لم يكن له مفتاح. */
const pick = (txb: Txb, map: Record<string, SiteTextKey>, id: string) =>
  map[id] ? txb(map[id]) : undefined;
const statuses: Record<string, SiteTextKey> = {
  pending: "x.orders.status.pending",
  accepted: "x.orders.status.accepted",
  preparing: "x.orders.status.preparing",
  ready: "x.orders.status.ready",
  declined: "x.orders.status.declined",
  completed: "x.orders.status.completed",
  cancelled: "x.orders.status.cancelled",
};
// مراحل تنفيذ الطلب كما تراها الأسرة المنتجة، وأزرار الانتقال من كل مرحلة.
const stages = [
  ["pending", "x.orders.stage.pending"],
  ["accepted", "x.orders.stage.accepted"],
  ["preparing", "x.orders.stage.preparing"],
  ["ready", "x.orders.stage.ready"],
  ["completed", "x.orders.stage.completed"],
] as const;
const producerStatus: Record<string, SiteTextKey> = {
  pending: "x.orders.producerStatus.pending",
  accepted: "x.orders.producerStatus.accepted",
  preparing: "x.orders.producerStatus.preparing",
  ready: "x.orders.producerStatus.ready",
  completed: "x.orders.producerStatus.completed",
  declined: "x.orders.producerStatus.declined",
  cancelled: "x.orders.producerStatus.cancelled",
};
type Action = {
  to: string;
  label: SiteTextKey;
  primary?: boolean;
  confirm?: SiteTextKey;
};
const cancelAction: Action = {
  to: "cancelled",
  label: "x.orders.action.cancel",
  confirm: "x.orders.action.cancelConfirm",
};
const actions: Record<string, Action[]> = {
  pending: [
    { to: "accepted", label: "x.orders.action.accept", primary: true },
    {
      to: "declined",
      label: "x.orders.action.decline",
      confirm: "x.orders.action.declineConfirm",
    },
  ],
  accepted: [
    {
      to: "preparing",
      label: "x.orders.action.startPreparing",
      primary: true,
    },
    cancelAction,
  ],
  preparing: [
    { to: "ready", label: "x.orders.action.ready", primary: true },
    cancelAction,
  ],
  ready: [
    { to: "completed", label: "x.orders.action.delivered", primary: true },
    cancelAction,
  ],
};
const groups: { title: SiteTextKey; match: string[] }[] = [
  { title: "x.orders.group.new", match: ["pending"] },
  {
    title: "x.orders.group.active",
    match: ["accepted", "preparing", "ready"],
  },
  {
    title: "x.orders.group.done",
    match: ["completed", "declined", "cancelled"],
  },
];
function whatsapp(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "");
  const text = `${message}\n${SITE_URL}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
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
export function Orders({ producer = false }: { producer?: boolean }) {
  const session = useSession();
  const { tx, txb } = useTx();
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
    if (confirmText && !(await askConfirm(confirmText))) return;
    setBusy(true);
    setError("");
    try {
      await api(endpoint, {
        method: "PATCH",
        saved: "toast.orderStatus",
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
      <h1>
        {producer
          ? tx("x.orders.list.titleProducer")
          : tx("x.orders.list.titleCustomer")}
      </h1>
      <Guard {...session} />
      <Message error={error} />
      {session.user && (
        <>
          <p className={s.muted}>{tx("x.orders.list.intro")}</p>
          {loaded && !orders.length && <p>{tx("x.orders.list.empty")}</p>}
          {draft && (
            <div>
              <button
                type="button"
                className={s.button}
                onClick={() => setDraft(null)}
              >
                {txb("x.orders.list.closeDraft")}
              </button>
              <p>{tx("x.orders.list.draftNote")}</p>
              <p>
                <a href={`/products/${draft.productId}`}>
                  {txb("x.orders.list.draftLink")}
                </a>
                . {tx("x.orders.list.draftAfterLink")}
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
                <section key={group.title} aria-label={txb(group.title)}>
                  <h2 className={s.groupTitle}>
                    {txb(group.title)}{" "}
                    <span className={s.tag}>{list.length}</span>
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
                  {order.snapshot.producerName} —{" "}
                  {pick(txb, statuses, order.status)}
                </p>
                <p>
                  {order.meal
                    ? `${txb("x.orders.list.mealPrefix", { meal: String(pick(txb, mealKeys, order.meal)) })} `
                    : ""}
                  {tx("x.orders.qtyPerDay", {
                    quantity: order.quantity,
                    unit: order.snapshot.unit,
                    days: order.days,
                  })}
                </p>
                <p>
                  <bdi>{order.startDate}</bdi> {tx("x.orders.dateTo")}{" "}
                  <bdi>{order.endDate}</bdi>
                </p>
                {order.snapshot.offer && (
                  <p>
                    {tx("x.orders.list.offerAtSend", {
                      label: order.snapshot.offer.label,
                    })}
                  </p>
                )}
                <p>
                  {tx("x.orders.list.priceAtSend", {
                    price: price(order, txb),
                  })}
                </p>
                {order.fulfillment && (
                  <p>
                    {tx("x.orders.list.method", {
                      method: pick(txb, methodKeys, order.fulfillment) ?? "",
                    })}
                  </p>
                )}
                {order.fulfillment === "pickup" &&
                  (order.pickupLocation ? (
                    <LocationLink
                      label={txb("x.orders.list.pickupLocation")}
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
                          ? tx("x.orders.list.pickupContact")
                          : tx("x.orders.list.pickupAfterAccept")}
                    </p>
                  ))}
                {order.fulfillment === "delivery" && order.deliveryLocation && (
                  <LocationLink
                    label={txb("x.orders.list.deliveryLocation")}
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
                    label={txb("x.orders.list.chatFamily")}
                    className={s.button}
                  />
                  <button
                    className={s.buttonSecondary}
                    disabled={busy}
                    onClick={() => reorder(order.id)}
                  >
                    {txb("x.orders.list.reorder")}
                  </button>
                </div>
                {!["declined", "cancelled"].includes(order.status) && (
                  <RatingBox
                    kind="product"
                    target={order.productId}
                    title={txb("x.orders.list.rateProduct")}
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

function price(order: Order, txb: Txb) {
  const value = order.snapshot.offer
    ? order.snapshot.offer.price
    : order.snapshot.price;
  return value === null
    ? txb("x.orders.priceAgreed")
    : txb("x.orders.unitPrice", { price: value });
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
  const { tx, txb } = useTx();
  const reached = stages.findIndex(([key]) => key === order.status);
  return (
    <article
      id={`order-${order.id}`}
      className={`${s.card} ${order.isNew ? s.cardNew : ""}`}
      style={{ overflowWrap: "anywhere" }}
    >
      <div className={s.orderHead}>
        <h3>{order.snapshot.productName}</h3>
        {order.isNew && (
          <span className={s.tagNew}>{tx("x.orders.producer.newTag")}</span>
        )}
      </div>
      <p className={s.orderStatus}>{pick(txb, producerStatus, order.status)}</p>
      {reached >= 0 && (
        <ol
          className={s.stepper}
          aria-label={txb("x.orders.producer.stagesLabel")}
        >
          {stages.map(([key, label], i) => (
            <li
              key={key}
              className={i <= reached ? s.stepDone : undefined}
              aria-current={i === reached ? "step" : undefined}
            >
              {txb(label)}
            </li>
          ))}
        </ol>
      )}
      <dl className={s.orderFacts}>
        <div>
          <dt>{tx("x.orders.producer.customer")}</dt>
          <dd>{order.name}</dd>
        </div>
        <div>
          <dt>{tx("x.orders.producer.quantity")}</dt>
          <dd>
            {tx("x.orders.qtyPerDay", {
              quantity: order.quantity,
              unit: order.snapshot.unit,
              days: order.days,
            })}
          </dd>
        </div>
        {order.meal && (
          <div>
            <dt>{tx("x.orders.producer.meal")}</dt>
            <dd>{pick(txb, mealKeys, order.meal)}</dd>
          </div>
        )}
        <div>
          <dt>{tx("x.orders.producer.period")}</dt>
          <dd>
            <bdi>{order.startDate}</bdi> {tx("x.orders.dateTo")}{" "}
            <bdi>{order.endDate}</bdi>
          </dd>
        </div>
        {order.snapshot.offer && (
          <div>
            <dt>{tx("x.orders.producer.offer")}</dt>
            <dd>{order.snapshot.offer.label}</dd>
          </div>
        )}
        {order.fulfillment && (
          <div>
            <dt>{tx("x.orders.producer.method")}</dt>
            <dd>{pick(txb, methodKeys, order.fulfillment)}</dd>
          </div>
        )}
        <div>
          <dt>{tx("x.orders.producer.priceAtSend")}</dt>
          <dd>{price(order, txb)}</dd>
        </div>
      </dl>
      {order.customerId && (
        <OrderChatButton
          orderId={order.id}
          label={txb("x.orders.producer.chatCustomer")}
        />
      )}
      {order.customerId && (
        <DirectoryButton target={{ customer: order.customerId }} />
      )}
      {order.customerId &&
        !["declined", "cancelled"].includes(order.status) && (
          <RatingBox
            kind="member"
            target={order.customerId}
            title={txb("x.orders.producer.rateCustomer")}
            compact
          />
        )}
      {order.fulfillment === "delivery" && order.deliveryLocation && (
        <LocationLink
          label={txb("x.orders.producer.deliveryLocation")}
          location={order.deliveryLocation}
        />
      )}
      {order.notes && (
        <p className={s.orderNotes}>
          {tx("x.orders.producer.notes", { notes: order.notes })}
        </p>
      )}
      {order.fulfillment === "delivery" && <CourierAssign order={order} />}
      <div className={s.actions}>
        <a className={s.contact} href={`tel:${order.phone}`}>
          {txb("x.orders.producer.call")} <bdi dir="ltr">{order.phone}</bdi>
        </a>
        <a
          className={s.contact}
          href={whatsapp(
            order.phone,
            txb("wa.orderFamily", { name: order.snapshot.productName }),
          )}
          target="_blank"
          rel="noopener noreferrer"
        >
          {txb("x.orders.producer.whatsapp")}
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
              onClick={() =>
                onUpdate(order.id, a.to, a.confirm && txb(a.confirm))
              }
            >
              {txb(a.label)}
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
  const { tx, txb } = useTx();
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
          <strong>{tx("x.orders.courier.label")}</strong> {order.courierName}
          {order.courierByMe
            ? ` ${txb("x.orders.courier.byMe")}`
            : ` ${txb("x.orders.courier.byFamily")}`}
          {order.courierStatus === "delivered"
            ? ` ${txb("x.orders.courier.delivered")}`
            : ""}
          {phone && order.courierStatus !== "delivered" && (
            <>
              {" "}
              <a href={`tel:+${phone}`}>{txb("x.orders.courier.call")}</a>
            </>
          )}
        </p>
      ) : null}
      {order.courierName ? (
        <OrderChatButton
          orderId={order.id}
          courier
          label={txb("x.orders.courier.chat")}
          className={s.buttonSecondary}
        />
      ) : (
        <p className={s.muted}>{tx("x.orders.courier.none")}</p>
      )}
      {canChoose && (
        <a
          className={s.buttonSecondary}
          href={`/couriers?order=${encodeURIComponent(order.id)}`}
        >
          {order.courierName
            ? txb("x.orders.courier.change")
            : txb("x.orders.courier.choose")}
        </a>
      )}
    </div>
  );
}

/** مندوب اختاره العميل: الأسرة ترسل له موقع الاستلام (يصله مع موقع العميل). */
function CourierPickupForm({ order }: { order: Order }) {
  const { txb } = useTx();
  const [error, setError] = useState(""),
    [done, setDone] = useState(""),
    [sending, setSending] = useState(false);
  async function send(form: FormData) {
    setSending(true);
    setError("");
    try {
      await api("/api/producer/orders/courier", {
        method: "PATCH",
        saved: "toast.courierRequested",
        body: JSON.stringify({
          orderId: order.id,
          pickupLocation: String(form.get("pickupLocation") ?? ""),
        }),
      });
      setDone(txb("x.orders.pickup.sent"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <form
      aria-label={txb("x.orders.pickup.formLabel")}
      onSubmit={(e) => {
        e.preventDefault();
        void send(new FormData(e.currentTarget));
      }}
    >
      <LocationInput
        name="pickupLocation"
        label={txb("x.orders.pickup.label")}
        hint={txb("x.orders.pickup.hintCustomerCourier")}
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
        {txb("x.orders.pickup.send")}
      </button>
    </form>
  );
}

/**
 * إسناد التوصيل لمندوب: يظهر المندوبون النشطون في تغطية الأسرة،
 * ويصل المندوب موقع الاستلام (موقع الأسرة) وموقع العميل للتوصيل.
 */
function CourierAssign({ order }: { order: Order }) {
  const { tx, txb } = useTx();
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
          saved: "toast.courierAssigned",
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
    v === null
      ? txb("x.orders.assign.priceAgreed")
      : txb("x.orders.sar", { amount: v });
  return (
    <div className={s.courierAssign}>
      {assigned && (
        <p>
          <strong>{tx("x.orders.assign.label")}</strong> {assigned}
          {order.courierByCustomer
            ? ` ${txb("x.orders.assign.byCustomer")}`
            : ""}
          {order.courierStatus === "delivered"
            ? ` ${txb("x.orders.courier.delivered")}`
            : ""}
        </p>
      )}
      {order.courierStatus === "delivered" && order.courierUserId && (
        <RatingBox
          kind="courier"
          target={order.courierUserId}
          title={txb("x.orders.assign.rateCourier")}
          compact
        />
      )}
      {order.courierByCustomer && order.courierStatus === "assigned" && (
        <CourierPickupForm order={order} />
      )}
      {canAssign && !open && (
        <button type="button" className={s.buttonSecondary} onClick={show}>
          {assigned
            ? txb("x.orders.courier.change")
            : txb("x.orders.assign.open")}
        </button>
      )}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void assign(new FormData(e.currentTarget));
          }}
        >
          {couriers === null && (
            <p className={s.muted}>{tx("x.orders.assign.loading")}</p>
          )}
          {couriers?.length === 0 && !error && (
            <p className={s.muted}>{tx("x.orders.assign.none")}</p>
          )}
          {!!couriers?.length && (
            <fieldset className={s.courierChoices}>
              <legend>{txb("x.orders.assign.pick")}</legend>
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
                    <span className={s.privateCourier}>
                      {tx("x.orders.assign.private")}
                    </span>
                  )}{" "}
                  {tx("x.orders.assign.cityLine", {
                    city: c.cityName,
                    price: priceText(c.cityPrice),
                  })}
                  {(c.centers ?? []).map((x) => (
                    <span key={x.name}>
                      {tx("x.orders.assign.centerLine", {
                        name: x.name,
                        price: priceText(x.price),
                      })}
                    </span>
                  ))}
                </label>
              ))}
            </fieldset>
          )}
          {!!couriers?.length && (
            <LocationInput
              name="pickupLocation"
              label={txb("x.orders.pickup.label")}
              hint={txb("x.orders.assign.hint")}
              defaultValue={order.courierPickup ?? order.familyPickup}
              required
            />
          )}
          <Message error={error} />
          <div className={s.actions}>
            {!!couriers?.length && (
              <button type="submit" className={s.button} disabled={sending}>
                {sending
                  ? txb("x.orders.assign.sending")
                  : txb("x.orders.assign.submit")}
              </button>
            )}
            <button
              type="button"
              className={s.buttonSecondary}
              onClick={() => setOpen(false)}
            >
              {txb("x.orders.assign.cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
