"use client";
import { DateParts } from "./date-parts";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
import { LocationInput } from "./location-share";
import { collectIssues, FormIssues, type FormIssue } from "./form-issues";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";

const plans = [
  ["daily", "x.subs.plan.daily"],
  ["weekly", "x.subs.plan.weekly"],
  ["monthly", "x.subs.plan.monthly"],
  ["period", "x.subs.plan.period"],
] as const;
const meals = [
  ["breakfast", "x.subs.meal.breakfast"],
  ["lunch", "x.subs.meal.lunch"],
  ["dinner", "x.subs.meal.dinner"],
] as const;
type PlanId = (typeof plans)[number][0];
type MealId = (typeof meals)[number][0];
type Txb = (key: SiteTextKey, vars?: Record<string, string | number>) => string;
const label = (
  txb: Txb,
  list: readonly (readonly [string, SiteTextKey])[],
  id: string,
) => {
  const key = list.find(([k]) => k === id)?.[1];
  return key ? txb(key) : id;
};
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(
    new Date(),
  );

type Plan = {
  enabled: boolean;
  daily: boolean;
  weekly: boolean;
  monthly: boolean;
  period: boolean;
  meals: MealId[];
  delivery: boolean;
  notes: string;
};
type MenuItem = { id: string; meal: MealId; name: string };
const statusLabel: Record<string, SiteTextKey | undefined> = {
  new: "x.subs.status.new",
  agreed: "x.subs.status.agreed",
  declined: "x.subs.status.declined",
  cancelled: "x.subs.status.cancelled",
};
const statusText = (txb: Txb, status: string) => {
  const key = statusLabel[status];
  return key ? txb(key) : status;
};
const menuExamples: Record<MealId, SiteTextKey> = {
  breakfast: "x.subs.menuExample.breakfast",
  lunch: "x.subs.menuExample.lunch",
  dinner: "x.subs.menuExample.dinner",
};
type IncomingRequest = {
  id: string;
  plan: PlanId;
  startDate: string;
  days: number | null;
  meals: MealId[];
  delivery: boolean;
  location: string | null;
  notes: string;
  status: string;
  conversationId: string | null;
  customerName: string;
  customerAgreedAt: string | null;
  contractId: string | null;
};

/** لوحة الأسرة ← «الاشتراكات»: ما تتيحه من أنواع ووجبات وتوصيل، والطلبات الواردة. */
export function FamilySubscriptions() {
  const session = useSession();
  const { tx, txb } = useTx();
  const [data, setData] = useState<{
    plan: Plan;
    approved: boolean;
    familyDelivers: boolean;
    requests: IncomingRequest[];
    menu: MenuItem[];
    schedule: {
      day: string;
      rows: {
        id: string;
        customerName: string;
        delivery: boolean;
        location: string | null;
        meal: MealId;
        dish: string | null;
      }[];
    };
  } | null>(null);
  async function call(url: string, body: unknown, method = "POST") {
    setError("");
    try {
      return await api<unknown>(url, { method, body: JSON.stringify(body) });
    } catch (err) {
      setError((err as Error).message);
      return null;
    }
  }
  async function reload() {
    setData(await api<NonNullable<typeof data>>("/api/producer/subscriptions"));
  }
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!session.user) return;
    api<NonNullable<typeof data>>("/api/producer/subscriptions")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, [session.user?.id]);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const d = await api<NonNullable<typeof data>>(
        "/api/producer/subscriptions",
        {
          method: "PUT",
          body: JSON.stringify({
            enabled: f.has("enabled"),
            daily: f.has("daily"),
            weekly: f.has("weekly"),
            monthly: f.has("monthly"),
            period: f.has("period"),
            meals: meals.map(([m]) => m).filter((m) => f.has("meal:" + m)),
            delivery: f.has("delivery"),
            notes: String(f.get("notes") ?? ""),
          }),
        },
      );
      setData(d);
      setSuccess(
        d.plan.enabled
          ? txb("x.subs.family.savedOn")
          : txb("x.subs.family.savedOff"),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell>
      <h1>{tx("x.subs.family.title")}</h1>
      <Guard {...session} />
      <Message error={error} success={success} />
      {data && (
        <>
          {!data.approved && (
            <p className={s.notice}>{tx("x.subs.family.notApproved")}</p>
          )}
          <form className={`${s.form} ${s.card}`} onSubmit={save}>
            <label className={s.pledge}>
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={data.plan.enabled}
              />
              <span>
                <strong>{tx("x.subs.family.acceptStrong")}</strong>{" "}
                {tx("x.subs.family.acceptRest")}
              </span>
            </label>
            <fieldset>
              <legend>{tx("x.subs.family.plansLegend")}</legend>
              <div className={s.checks}>
                {plans.map(([id, nameKey]) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      name={id}
                      defaultChecked={data.plan[id]}
                    />
                    {txb(nameKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>{tx("x.subs.common.mealsLegend")}</legend>
              <div className={s.checks}>
                {meals.map(([id, nameKey]) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      name={"meal:" + id}
                      defaultChecked={data.plan.meals.includes(id)}
                    />
                    {txb(nameKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className={s.checks}>
              <span>
                <input
                  type="checkbox"
                  name="delivery"
                  defaultChecked={data.plan.delivery}
                  disabled={!data.familyDelivers}
                />{" "}
                {tx("x.subs.common.withDelivery")}
              </span>
              {!data.familyDelivers && (
                <small className={s.muted}>
                  {tx("x.subs.family.deliveryOffHint")}
                </small>
              )}
            </label>
            <label className={s.field}>
              {tx("x.subs.family.notesLabel")}
              <textarea
                name="notes"
                maxLength={500}
                rows={2}
                defaultValue={data.plan.notes}
                placeholder={txb("x.subs.family.notesPlaceholder")}
              />
            </label>
            <button className={s.button} disabled={busy}>
              {busy ? txb("x.subs.family.saving") : txb("x.subs.family.save")}
            </button>
          </form>
          <section
            className={s.card}
            aria-label={txb("x.subs.family.menuTitle")}
          >
            <h2>{tx("x.subs.family.menuTitle")}</h2>
            <p className={s.muted}>{tx("x.subs.family.menuHint")}</p>
            {meals.map(([id, nameKey]) => {
              const name = txb(nameKey);
              const items = data.menu.filter((m) => m.meal === id);
              return (
                <div key={id} className={s.menuMeal}>
                  <h3>{name}</h3>
                  {items.length === 0 ? (
                    <p className={s.muted}>{tx("x.subs.family.menuEmpty")}</p>
                  ) : (
                    <ul>
                      {items.map((m) => (
                        <li key={m.id}>
                          {m.name}{" "}
                          <button
                            type="button"
                            className={s.linkButton}
                            aria-label={txb("x.subs.family.menuDeleteAria", {
                              name: m.name,
                            })}
                            onClick={async () => {
                              if (
                                await call(
                                  "/api/producer/subscriptions/menu",
                                  { id: m.id },
                                  "PATCH",
                                )
                              )
                                await reload();
                            }}
                          >
                            {txb("x.subs.family.menuDelete")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form
                    className={s.menuAdd}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = e.currentTarget;
                      const name = String(
                        new FormData(form).get("name") ?? "",
                      ).trim();
                      if (!name) return;
                      if (
                        await call("/api/producer/subscriptions/menu", {
                          meal: id,
                          name,
                        })
                      ) {
                        form.reset();
                        await reload();
                      }
                    }}
                  >
                    <label className={s.field}>
                      <span className="sr-only">
                        {txb("x.subs.family.menuNewDish", { meal: name })}
                      </span>
                      <input
                        name="name"
                        maxLength={120}
                        placeholder={txb(menuExamples[id])}
                      />
                    </label>
                    <button className={s.buttonSecondary}>
                      {txb("x.subs.family.menuAdd", { meal: name })}
                    </button>
                  </form>
                </div>
              );
            })}
          </section>
          <section
            className={s.card}
            aria-label={txb("x.subs.family.tomorrowTitle")}
          >
            <h2>
              {tx("x.subs.family.tomorrowTitle")} <bdi>{data.schedule.day}</bdi>
            </h2>
            {data.schedule.rows.length === 0 ? (
              <p className={s.muted}>{tx("x.subs.family.tomorrowEmpty")}</p>
            ) : (
              <ul className={s.scheduleList}>
                {data.schedule.rows.map((r) => (
                  <li key={`${r.id}-${r.meal}`}>
                    <strong>{r.customerName}</strong> ·{" "}
                    {label(txb, meals, r.meal)}:{" "}
                    {r.dish ?? <em>{tx("x.subs.family.noDish")}</em>}
                    {" · "}
                    {r.delivery
                      ? txb("x.subs.common.delivery")
                      : txb("x.subs.common.pickup")}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section
            className={s.card}
            aria-label={txb("x.subs.family.requestsTitle")}
          >
            <h2>{tx("x.subs.family.requestsTitle")}</h2>
            {data.requests.length === 0 ? (
              <p className={s.muted}>{tx("x.subs.family.requestsEmpty")}</p>
            ) : (
              <ul className={s.courierList}>
                {data.requests.map((r) => (
                  <li key={r.id} className={s.card}>
                    <h3>{r.customerName}</h3>
                    <p>
                      {label(txb, plans, r.plan)}
                      {r.plan === "period"
                        ? ` ${txb("x.subs.common.daysParen", { days: String(r.days) })}`
                        : ""}
                      {" · "}
                      {tx("x.subs.common.starts")} <bdi>{r.startDate}</bdi>
                    </p>
                    <p>
                      {r.meals.map((m) => label(txb, meals, m)).join("، ")} ·{" "}
                      {r.delivery
                        ? txb("x.subs.common.withDelivery")
                        : txb("x.subs.common.pickup")}
                    </p>
                    {r.notes && <p className={s.muted}>{r.notes}</p>}
                    <p>
                      {tx("x.subs.common.status")}{" "}
                      <strong>{statusText(txb, r.status)}</strong>
                    </p>
                    {r.status === "new" &&
                      (r.customerAgreedAt ? (
                        <>
                          <p className={s.notice}>
                            {tx("x.subs.family.customerAgreedNotice")}
                          </p>
                          <button
                            type="button"
                            className={s.button}
                            onClick={async () => {
                              if (
                                await call(
                                  "/api/producer/subscriptions/decide",
                                  {
                                    id: r.id,
                                    status: "agreed",
                                  },
                                )
                              ) {
                                await reload();
                                setSuccess(txb("x.subs.family.approvedSaved"));
                              }
                            }}
                          >
                            {txb("x.subs.family.approve")}
                          </button>
                        </>
                      ) : (
                        <p className={s.muted}>
                          {tx("x.subs.family.waitingCustomer")}
                        </p>
                      ))}
                    {r.contractId && (
                      <Link
                        href={`/contracts/${encodeURIComponent(r.contractId)}`}
                      >
                        {txb("x.subs.common.contractLink")}
                      </Link>
                    )}
                    {r.status === "new" && (
                      <button
                        type="button"
                        className={s.buttonSecondary}
                        onClick={async () => {
                          if (
                            await call("/api/producer/subscriptions/decide", {
                              id: r.id,
                              status: "declined",
                            })
                          )
                            await reload();
                        }}
                      >
                        {txb("x.subs.family.decline")}
                      </button>
                    )}
                    {r.conversationId && (
                      <Link
                        href={`/messages?c=${encodeURIComponent(r.conversationId)}`}
                      >
                        {txb("x.subs.family.chatLink")}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </AccountShell>
  );
}

/**
 * «طلب اشتراك» في بطاقة الأسرة: النوع وتاريخ البدء (وعدد الأيام للمدة المحددة) والوجبات والتوصيل،
 * ثم يُحوَّل العميل إلى المحادثة مع الأسرة للاتفاق.
 */
export function SubscriptionRequest({
  family,
  familyName,
  plans: allowed,
  meals: allowedMeals,
  delivery,
}: {
  family: string;
  familyName: string;
  plans: PlanId[];
  meals: MealId[];
  delivery: boolean;
}) {
  const session = useSession();
  const { tx, txb } = useTx();
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<PlanId | "">("");
  const [withDelivery, setWithDelivery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<FormIssue[]>([]);
  if (!session.ready) return null;
  if (!session.user)
    return (
      <Link className="button" href="/login">
        {txb("x.subs.request.loginCta")}
      </Link>
    );
  if (!open)
    return (
      <button type="button" className="button" onClick={() => setOpen(true)}>
        {txb("x.subs.request.open")}
      </button>
    );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const found = collectIssues(form);
    setIssues(found);
    if (found.length) return;
    const f = new FormData(form);
    if (!allowedMeals.some((m) => f.has("meal:" + m))) {
      setError(txb("x.subs.request.mealRequired"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const d = await api<{ conversationId: string }>("/api/subscriptions", {
        method: "POST",
        saved: "toast.subscriptionSent",
        body: JSON.stringify({
          family,
          plan: f.get("plan"),
          startDate: f.get("startDate"),
          days: f.get("plan") === "period" ? Number(f.get("days")) : null,
          meals: allowedMeals.filter((m) => f.has("meal:" + m)),
          delivery: f.has("delivery"),
          location: String(f.get("location") ?? ""),
          notes: String(f.get("notes") ?? ""),
        }),
      });
      window.location.assign(
        `/messages?c=${encodeURIComponent(d.conversationId)}`,
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <form
      className="subscription-form"
      onSubmit={submit}
      noValidate
      aria-label={txb("x.subs.request.formAria", { name: familyName })}
    >
      <fieldset>
        <legend>{tx("x.subs.common.planType")}</legend>
        {allowed.map((id) => (
          <label key={id} className="subscription-choice">
            <input
              type="radio"
              name="plan"
              value={id}
              required
              data-label={txb("x.subs.common.planType")}
              onChange={() => setPlan(id)}
            />
            {label(txb, plans, id)}
          </label>
        ))}
      </fieldset>
      {plan && (
        <div className="subscription-dates">
          <DateParts
            name="startDate"
            label={txb("x.subs.request.startLabel", {
              plan: label(txb, plans, plan),
            })}
            required
            min={today()}
            fromYear={Number(today().slice(0, 4))}
            toYear={Number(today().slice(0, 4)) + 1}
          />
          {plan === "period" && (
            <label>
              {tx("x.subs.request.days")}
              <input
                type="number"
                name="days"
                required
                min={1}
                max={365}
                inputMode="numeric"
              />
            </label>
          )}
        </div>
      )}
      <fieldset>
        <legend>{tx("x.subs.common.mealsLegend")}</legend>
        {allowedMeals.map((id) => (
          <label key={id} className="subscription-choice">
            <input type="checkbox" name={"meal:" + id} />
            {label(txb, meals, id)}
          </label>
        ))}
      </fieldset>
      {delivery && (
        <label className="subscription-choice">
          <input
            type="checkbox"
            name="delivery"
            checked={withDelivery}
            onChange={(e) => setWithDelivery(e.target.checked)}
          />
          {tx("x.subs.common.withDelivery")}
        </label>
      )}
      {withDelivery && (
        <LocationInput
          name="location"
          label={txb("x.subs.request.locationLabel")}
          hint={txb("x.subs.request.locationHint")}
          required
        />
      )}
      <label>
        {tx("x.subs.request.notes")}
        <textarea name="notes" rows={2} maxLength={1000} />
      </label>
      <FormIssues issues={issues} />
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="subscription-actions">
        <button className="button" disabled={busy}>
          {busy ? txb("x.subs.request.sending") : txb("x.subs.request.submit")}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => setOpen(false)}
        >
          {txb("x.subs.request.cancel")}
        </button>
      </div>
    </form>
  );
}

type MySubscription = {
  id: string;
  familyName: string;
  slug: string;
  plan: PlanId;
  startDate: string;
  endDate: string | null;
  days: number | null;
  meals: MealId[];
  delivery: boolean;
  status: string;
  conversationId: string | null;
  customerAgreedAt: string | null;
  contractId: string | null;
  defaults: Partial<Record<MealId, string>>;
  overrides: { day: string; meal: MealId; itemId: string }[];
  menu: MenuItem[];
  itemNames: Record<string, string>;
  /** الأيام القادمة القابلة للتعديل (من الغد). */
  upcoming: string[];
};

const dayName = (day: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));

/**
 * «اشتراكاتي»: بعد الاتفاق يختار العميل طبقًا دائمًا لكل وجبة من قائمة الأسرة،
 * ويغيّر طبق أي يوم قادم قبله بيوم على الأقل (يوم اليوم مقفل).
 */
export function MySubscriptions() {
  const session = useSession();
  const { tx, txb } = useTx();
  const [data, setData] = useState<{
    today: string;
    firstEditable: string;
    subscriptions: MySubscription[];
  } | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!session.user) return;
    api<NonNullable<typeof data>>("/api/subscriptions/mine")
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, [session.user?.id]);
  async function put(body: Record<string, unknown>, done: string) {
    setError("");
    setSaved("");
    try {
      setData(
        await api<NonNullable<typeof data>>("/api/subscriptions/mine", {
          method: "PUT",
          body: JSON.stringify(body),
        }),
      );
      setSaved(done);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <AccountShell>
      <h1>{tx("x.subs.mine.title")}</h1>
      <Guard {...session} />
      <Message error={error} success={saved} />
      {data && data.subscriptions.length === 0 && (
        <p className={s.notice}>
          {tx("x.subs.mine.empty")}{" "}
          <Link href="/subscriptions">{txb("x.subs.mine.browse")}</Link>
        </p>
      )}
      {data?.subscriptions.map((sub) => {
        const name = (id?: string) =>
          (id && sub.itemNames[id]) ||
          sub.menu.find((m) => m.id === id)?.name ||
          "";
        return (
          <section
            key={sub.id}
            className={s.card}
            aria-label={txb("x.subs.mine.cardAria", { name: sub.familyName })}
          >
            <h2>
              <Link href={`/producers/${sub.slug}`}>{sub.familyName}</Link>
            </h2>
            <p>
              {label(txb, plans, sub.plan)}
              {" · "}
              {tx("x.subs.common.from")} <bdi>{sub.startDate}</bdi>
              {sub.endDate ? (
                <>
                  {" "}
                  {tx("x.subs.common.to")} <bdi>{sub.endDate}</bdi>
                </>
              ) : (
                ` ${txb("x.subs.common.ongoing")}`
              )}{" "}
              · {sub.meals.map((m) => label(txb, meals, m)).join("، ")}
            </p>
            <p>
              {tx("x.subs.common.status")}{" "}
              <strong>{statusText(txb, sub.status)}</strong>
              {sub.conversationId && (
                <>
                  {" · "}
                  <Link
                    href={`/messages?c=${encodeURIComponent(sub.conversationId)}`}
                  >
                    {txb("x.subs.mine.chat")}
                  </Link>
                </>
              )}
            </p>
            {sub.contractId && (
              <p>
                <Link href={`/contracts/${encodeURIComponent(sub.contractId)}`}>
                  {txb("x.subs.common.contractLink")}
                </Link>
              </p>
            )}
            {sub.status === "new" &&
              (sub.customerAgreedAt ? (
                <p className={s.notice}>{tx("x.subs.mine.agreedWaiting")}</p>
              ) : (
                <div className={s.actions}>
                  <button
                    type="button"
                    className={s.button}
                    onClick={async () => {
                      setError("");
                      try {
                        setData(
                          await api<NonNullable<typeof data>>(
                            "/api/subscriptions/agree",
                            {
                              method: "POST",
                              body: JSON.stringify({ id: sub.id }),
                            },
                          ),
                        );
                        setSaved(txb("x.subs.mine.agreeSaved"));
                      } catch (err) {
                        setError((err as Error).message);
                      }
                    }}
                  >
                    {txb("x.subs.mine.agree")}
                  </button>
                  <small className={s.muted}>
                    {tx("x.subs.mine.agreeHint")}
                  </small>
                </div>
              ))}
            {sub.status !== "agreed" ? (
              <p className={s.muted}>{tx("x.subs.mine.pickAfter")}</p>
            ) : (
              <>
                <h3>{tx("x.subs.mine.defaultsTitle")}</h3>
                <div className={s.grid}>
                  {sub.meals.map((meal) => {
                    const options = sub.menu.filter((m) => m.meal === meal);
                    return (
                      <label key={meal} className={s.field}>
                        {label(txb, meals, meal)}
                        <select
                          value={sub.defaults[meal] ?? ""}
                          onChange={(e) =>
                            e.target.value &&
                            put(
                              {
                                kind: "default",
                                id: sub.id,
                                meal,
                                itemId: e.target.value,
                              },
                              txb("x.subs.mine.defaultSaved", {
                                meal: label(txb, meals, meal),
                              }),
                            )
                          }
                        >
                          <option value="">
                            {options.length
                              ? txb("x.subs.mine.pickDish")
                              : txb("x.subs.mine.noDishes")}
                          </option>
                          {sub.defaults[meal] &&
                            !options.some(
                              (o) => o.id === sub.defaults[meal],
                            ) && (
                              <option value={sub.defaults[meal]}>
                                {txb("x.subs.mine.goneDish", {
                                  name: name(sub.defaults[meal]),
                                })}
                              </option>
                            )}
                          {options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </div>
                <h3>{tx("x.subs.mine.upcomingTitle")}</h3>
                <p className={s.muted}>
                  {tx("x.subs.mine.upcomingHintBefore")}
                  <bdi>{data.today}</bdi>
                  {tx("x.subs.mine.upcomingHintAfter")}
                </p>
                <ul className={s.subDays}>
                  {sub.upcoming.map((day) => (
                    <li key={day}>
                      <strong>{dayName(day)}</strong>
                      {sub.meals.map((meal) => {
                        const override = sub.overrides.find(
                          (o) => o.day === day && o.meal === meal,
                        );
                        const options = sub.menu.filter((m) => m.meal === meal);
                        return (
                          <label key={meal}>
                            <span>{label(txb, meals, meal)}</span>
                            <select
                              aria-label={`${label(txb, meals, meal)} ${dayName(day)}`}
                              value={override?.itemId ?? ""}
                              onChange={(e) =>
                                put(
                                  {
                                    kind: "day",
                                    id: sub.id,
                                    day,
                                    meal,
                                    itemId: e.target.value || null,
                                  },
                                  txb("x.subs.mine.daySaved", {
                                    meal: label(txb, meals, meal),
                                    day: dayName(day),
                                  }),
                                )
                              }
                            >
                              <option value="">
                                {sub.defaults[meal]
                                  ? txb("x.subs.mine.defaultOption", {
                                      name: name(sub.defaults[meal]),
                                    })
                                  : txb("x.subs.mine.defaultUnset")}
                              </option>
                              {options.map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}
    </AccountShell>
  );
}

type ContractView = {
  id: string;
  number: number;
  familyName: string;
  customerName: string;
  terms: {
    planLabel: string;
    startDate: string;
    endDate: string | null;
    days: number | null;
    mealLabels: string[];
    delivery: boolean;
    location: string | null;
    notes: string;
  };
  transcript: { side: string; sender: string; body: string; at: string }[];
  customerAgreedAt: string;
  familyAgreedAt: string;
  contentHash: string;
};
const when = (at: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Riyadh",
  }).format(new Date(at));

/** عقد الاشتراك: ثابت للطرفين والإدارة، للاطلاع والطباعة فقط. */
export function ContractPage({ id }: { id: string }) {
  const session = useSession();
  const { tx, txb } = useTx();
  const [contract, setContract] = useState<ContractView | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session.user) return;
    api<{ contract: ContractView }>(
      `/api/subscriptions/contracts/${encodeURIComponent(id)}`,
    )
      .then((d) => setContract(d.contract))
      .catch((e) => setError((e as Error).message));
  }, [session.user?.id, id]);
  return (
    <AccountShell navigation={false}>
      <Guard {...session} />
      <Message error={error} />
      {contract && (
        <article className="contract" aria-label={txb("x.subs.contract.aria")}>
          <h1>{tx("x.subs.contract.title", { number: contract.number })}</h1>
          <p className="contract-lock">{tx("x.subs.contract.lock")}</p>
          <dl>
            <dt>{tx("x.subs.contract.family")}</dt>
            <dd>{contract.familyName}</dd>
            <dt>{tx("x.subs.contract.customer")}</dt>
            <dd>{contract.customerName}</dd>
            <dt>{tx("x.subs.common.planType")}</dt>
            <dd>
              {contract.terms.planLabel}
              {contract.terms.days
                ? ` ${txb("x.subs.common.daysParen", { days: contract.terms.days })}`
                : ""}
            </dd>
            <dt>{tx("x.subs.contract.duration")}</dt>
            <dd>
              {tx("x.subs.common.from")} <bdi>{contract.terms.startDate}</bdi>
              {contract.terms.endDate ? (
                <>
                  {" "}
                  {tx("x.subs.common.to")} <bdi>{contract.terms.endDate}</bdi>
                </>
              ) : (
                ` ${txb("x.subs.common.ongoing")}`
              )}
            </dd>
            <dt>{tx("x.subs.common.mealsLegend")}</dt>
            <dd>{contract.terms.mealLabels.join("، ")}</dd>
            <dt>{tx("x.subs.contract.handover")}</dt>
            <dd>
              {contract.terms.delivery
                ? contract.terms.location
                  ? txb("x.subs.contract.deliveryTo", {
                      location: contract.terms.location,
                    })
                  : txb("x.subs.common.delivery")
                : txb("x.subs.contract.pickupFamily")}
            </dd>
            {contract.terms.notes && (
              <>
                <dt>{tx("x.subs.contract.notes")}</dt>
                <dd>{contract.terms.notes}</dd>
              </>
            )}
            <dt>{tx("x.subs.contract.customerAgreed")}</dt>
            <dd>{when(contract.customerAgreedAt)}</dd>
            <dt>{tx("x.subs.contract.familyAgreed")}</dt>
            <dd>{when(contract.familyAgreedAt)}</dd>
          </dl>
          <h2>{tx("x.subs.contract.transcript")}</h2>
          <ol className="contract-transcript">
            {contract.transcript.map((m, i) => (
              <li key={i} className={m.side}>
                <strong>{m.sender}</strong> <small>{when(m.at)}</small>
                <p>{m.body}</p>
              </li>
            ))}
          </ol>
          <p className="contract-hash">
            {tx("x.subs.contract.hash")}{" "}
            <bdi dir="ltr">{contract.contentHash}</bdi>
          </p>
          <button
            type="button"
            className="button secondary no-print"
            onClick={() => window.print()}
          >
            {txb("x.subs.contract.print")}
          </button>
        </article>
      )}
    </AccountShell>
  );
}

/** الإدارة ← «عقود الاشتراكات»: كل العقود الثابتة، ولكل عقد صفحته. */
export function ContractsAdmin() {
  const { tx, txb } = useTx();
  const [list, setList] = useState<
    | {
        id: string;
        number: number;
        familyName: string;
        customerName: string;
        plan: string;
        startDate: string;
        familyAgreedAt: string;
      }[]
    | null
  >(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ contracts: NonNullable<typeof list> }>("/api/admin/contracts")
      .then((d) => setList(d.contracts))
      .catch((e) => setError((e as Error).message));
  }, []);
  return (
    <section aria-label={txb("x.subs.contractsAdmin.title")}>
      <h2>{tx("x.subs.contractsAdmin.title")}</h2>
      <p className={s.muted}>{tx("x.subs.contractsAdmin.intro")}</p>
      <Message error={error} />
      {list === null && !error ? (
        <p role="status">{tx("x.subs.contractsAdmin.loading")}</p>
      ) : list?.length ? (
        <ul className={s.courierList}>
          {list.map((k) => (
            <li key={k.id} className={s.card}>
              <h3>{tx("x.subs.contractsAdmin.item", { number: k.number })}</h3>
              <p>
                {k.familyName} ← {k.customerName}
              </p>
              <p>
                {k.plan}
                {" · "}
                {tx("x.subs.common.starts")} <bdi>{k.startDate}</bdi>
                {" · "}
                {tx("x.subs.contractsAdmin.signed")} {when(k.familyAgreedAt)}
              </p>
              {/* داخل اللوحة وبجلستها، لا صفحة العقد في الموقع. */}
              <Link href={`/admin/contracts/${encodeURIComponent(k.id)}`}>
                {txb("x.subs.contractsAdmin.view")}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.notice}>{tx("x.subs.contractsAdmin.empty")}</p>
      )}
    </section>
  );
}
