"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AccountShell, Guard, Message, api, s, useSession } from "./shared";
import { DurationPicker } from "./duration-picker";
import { useTx } from "@/components/site-texts";
import type { SiteTextKey } from "@/lib/site-texts";
type Offer = {
  id: string;
  title: string;
  description: string;
  terms: string;
  price: number | null;
  productId: string | null;
  audience: string;
  meal: string;
  startsAt: string;
  /** null = دائم. */
  endsAt: string | null;
  enabled: boolean;
  producerName: string;
  producerSlug: string;
  /** «عروض أسرتي» فقط: الإحصائيات والحالة. */
  views?: number;
  orders?: number;
  state?: "active" | "scheduled" | "expired" | "disabled";
};
/** مفاتيح «نصوص الموقع» لحالات العرض والجمهور والوجبات (تُقرأ عند العرض). */
const STATES = {
  active: "x.familyProducts.offers.stateActive",
  scheduled: "x.familyProducts.offers.stateScheduled",
  expired: "x.familyProducts.offers.stateExpired",
  disabled: "x.familyProducts.offers.stateDisabled",
} as const satisfies Record<string, SiteTextKey>;
const audiences = {
  general: "x.familyProducts.offers.audienceGeneral",
  students: "x.familyProducts.offers.audienceStudents",
  employees: "x.familyProducts.offers.audienceEmployees",
  families: "x.familyProducts.offers.audienceFamilies",
} as const satisfies Record<string, SiteTextKey>;
const meals = {
  breakfast: "x.familyProducts.offers.mealBreakfast",
  lunch: "x.familyProducts.offers.mealLunch",
  dinner: "x.familyProducts.offers.mealDinner",
  occasion: "x.familyProducts.offers.mealOccasion",
} as const satisfies Record<string, SiteTextKey>;
const localTime = (value: string) => {
  const d = new Date(value);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
/** معاملات الرابط غير الفارغة فقط («?region=…&mine=…»، أو لا شيء). */
const query = (values: Record<string, string>) => {
  const qs = new URLSearchParams(
    Object.entries(values).filter(([, v]) => v),
  ).toString();
  return qs ? `?${qs}` : "";
};
export function Offers({
  manage = false,
  region = "",
  mine = "",
  scope,
}: {
  manage?: boolean;
  /** نطاق الزائر: عروض منطقته وما يُشحن لكل المناطق. */
  region?: string;
  /** اختيار المنطقة (من الصفحة). */
  scope?: React.ReactNode;
  /** فلاتر العضو المفعّلة (?mine=…). */
  mine?: string;
}) {
  const session = useSession();
  const { tx, txb } = useTx();
  /** نص المفتاح، ولا شيء لقيمة غير معروفة (كما كان). */
  const known = (key: SiteTextKey | undefined) => (key ? txb(key) : undefined);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [products, setProducts] = useState<{ id: string; name: string }[]>([]);
  const [editing, setEditing] = useState<Offer | null | undefined>();
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // بداية العرض في النموذج (لحساب النهاية بالساعات).
  const [start, setStart] = useState("");
  async function load() {
    const d = await api<{ offers: Offer[] }>(
      manage ? "/api/producer/offers" : `/api/offers${query({ region, mine })}`,
    );
    setOffers(d.offers);
    setLoaded(true);
  }
  useEffect(() => {
    if (!session.ready) return;
    if (manage && !session.user) return;
    load().catch((e) => setError(e.message));
    if (manage)
      api<{ products: { id: string; name: string }[] }>(
        "/api/producer/products",
      )
        .then((d) => setProducts(d.products))
        .catch((e) => setError(e.message));
    else if (session.user)
      api<{ groups: string[] }>("/api/offers/preferences")
        .then((d) => setGroups(d.groups))
        .catch((e) => setError(e.message));
  }, [session.ready, session.user, manage, region, mine]);
  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/offers/preferences", {
        method: "PUT",
        saved: "toast.offerPrefs",
        body: JSON.stringify({ groups }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setSuccess("");
    // المصطلح واحد (قرار المالك 2026-11-23): «إضافة العرض» ← «تمت إضافة العرض».
    const done = editing
      ? txb("x.familyProducts.offers.savedEdit")
      : txb("x.familyProducts.offers.savedNew");
    try {
      await api("/api/producer/offers", {
        method: editing ? "PATCH" : "POST",
        saved: done,
        body: JSON.stringify({
          id: editing?.id,
          title: f.get("title"),
          description: f.get("description"),
          terms: f.get("terms"),
          price: f.get("price") === "" ? null : Number(f.get("price")),
          productId: f.get("productId") || null,
          audience: f.get("audience"),
          meal: f.get("meal"),
          startsAt: new Date(String(f.get("startsAt"))).toISOString(),
          endsAt: f.get("endsAt") ? String(f.get("endsAt")) : null,
          enabled: f.get("enabled") === "on",
        }),
      });
      await load();
      setEditing(undefined);
      setSuccess(`${done} ✓`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle(offer: Offer) {
    setBusy(true);
    setError("");
    try {
      await api("/api/producer/offers", {
        method: "PATCH",
        saved: offer.enabled
          ? txb("x.familyProducts.offers.toastDisabled")
          : txb("x.familyProducts.offers.toastEnabled"),
        body: JSON.stringify({
          id: offer.id,
          title: offer.title,
          description: offer.description,
          terms: offer.terms,
          price: offer.price,
          productId: offer.productId,
          audience: offer.audience,
          meal: offer.meal,
          startsAt: new Date(offer.startsAt).toISOString(),
          endsAt: offer.endsAt ? new Date(offer.endsAt).toISOString() : null,
          enabled: !offer.enabled,
        }),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <AccountShell navigation={manage}>
      <h1>
        {manage
          ? txb("x.familyProducts.offers.titleManage")
          : txb("x.familyProducts.offers.titlePublic")}
      </h1>
      {!manage && scope}
      <p>{tx("x.familyProducts.offers.disclaimer")}</p>
      {manage && <Guard {...session} />}
      <Message error={error} success={success} />
      {!manage &&
        (session.user ? (
          <form onSubmit={savePreferences} className={s.form}>
            <fieldset>
              <legend>{txb("x.familyProducts.offers.prefsLegend")}</legend>
              <p>{tx("x.familyProducts.offers.prefsNote")}</p>
              {Object.entries(audiences)
                .filter(([k]) => k !== "general")
                .map(([k, v]) => (
                  <label className={s.checks} key={k}>
                    <input
                      type="checkbox"
                      checked={groups.includes(k)}
                      onChange={(e) =>
                        setGroups(
                          e.target.checked
                            ? [...groups, k]
                            : groups.filter((g) => g !== k),
                        )
                      }
                    />
                    {txb(v)}
                  </label>
                ))}
            </fieldset>
            <button className={s.button} disabled={busy}>
              {txb("x.familyProducts.offers.prefsSave")}
            </button>
          </form>
        ) : (
          <p>
            <Link href="/login">
              {txb("x.familyProducts.offers.loginLink")}
            </Link>{" "}
            {tx("x.familyProducts.offers.loginRest")}
          </p>
        ))}
      {manage && session.user && (
        <>
          <button
            className={s.button}
            onClick={() => {
              setStart(localTime(new Date().toISOString()));
              setEditing(null);
            }}
          >
            {txb("x.familyProducts.offers.addButton")}
          </button>
          {editing !== undefined && (
            <form
              className={s.form}
              style={{ minWidth: 0 }}
              onSubmit={save}
              key={editing?.id ?? "new"}
            >
              <h2>
                {editing
                  ? txb("x.familyProducts.offers.formEditTitle")
                  : txb("x.familyProducts.offers.formNewTitle")}
              </h2>
              <label className={s.field}>
                {txb("x.familyProducts.offers.fieldTitle")}
                <input
                  name="title"
                  required
                  maxLength={120}
                  defaultValue={editing?.title}
                />
              </label>
              <label className={s.field}>
                {txb("x.familyProducts.offers.fieldDescription")}
                <textarea
                  name="description"
                  maxLength={2000}
                  defaultValue={editing?.description}
                />
              </label>
              <label className={s.field}>
                {txb("x.familyProducts.offers.fieldTerms")}
                <textarea
                  name="terms"
                  required
                  maxLength={2000}
                  defaultValue={editing?.terms}
                />
              </label>
              <label className={s.field}>
                {txb("x.familyProducts.offers.fieldPrice")}
                <input
                  name="price"
                  type="number"
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  defaultValue={editing?.price ?? ""}
                />
              </label>
              <label className={s.field}>
                <span className="sr-only">
                  {txb("x.familyProducts.offers.productSr")}
                </span>
                <select
                  name="productId"
                  defaultValue={editing?.productId ?? ""}
                >
                  <option value="">
                    {txb("x.familyProducts.offers.productNone")}
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={s.field}>
                <span className="sr-only">
                  {txb("x.familyProducts.offers.audienceField")}
                </span>
                <select
                  required
                  name="audience"
                  defaultValue={editing?.audience ?? ""}
                >
                  <option value="" disabled>
                    {txb("x.familyProducts.offers.audienceField")}
                  </option>
                  {Object.entries(audiences).map(([k, v]) => (
                    <option key={k} value={k}>
                      {txb(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={s.field}>
                <span className="sr-only">
                  {txb("x.familyProducts.offers.mealSr")}
                </span>
                <select required name="meal" defaultValue={editing?.meal ?? ""}>
                  <option value="" disabled>
                    {txb("x.familyProducts.offers.mealPlaceholder")}
                  </option>
                  {Object.entries(meals).map(([k, v]) => (
                    <option key={k} value={k}>
                      {txb(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={s.field}>
                {txb("x.familyProducts.offers.fieldStart")}
                <input
                  type="datetime-local"
                  name="startsAt"
                  required
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <DurationPicker
                key={editing?.id ?? "new"}
                label={txb("x.familyProducts.offers.durationLabel")}
                name="endsAt"
                start={start ? new Date(start).toISOString() : null}
                value={editing ? editing.endsAt : null}
              />
              <label className={s.checks}>
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={editing?.enabled ?? false}
                />
                {txb("x.familyProducts.offers.enable")}
              </label>
              <button className={s.button} disabled={busy}>
                {busy
                  ? editing
                    ? txb("x.familyProducts.common.saving")
                    : txb("x.familyProducts.common.adding")
                  : editing
                    ? txb("x.familyProducts.common.saveChanges")
                    : txb("x.familyProducts.offers.submitNew")}
              </button>
              <button
                className={s.button}
                type="button"
                onClick={() => setEditing(undefined)}
              >
                {txb("x.familyProducts.common.cancel")}
              </button>
            </form>
          )}
        </>
      )}
      {!loaded && !error && (
        <p role="status">{tx("x.familyProducts.offers.loading")}</p>
      )}
      {loaded && offers.length === 0 && (
        <p>{tx("x.familyProducts.offers.empty")}</p>
      )}
      <div className={s.form}>
        {offers.map((o) => (
          <article
            key={o.id}
            className={s.notice}
            style={{ minWidth: 0, overflowWrap: "anywhere" }}
          >
            <h2>{o.title}</h2>
            <p>
              {o.producerName} · {known(meals[o.meal as keyof typeof meals])} ·{" "}
              {known(audiences[o.audience as keyof typeof audiences])}
            </p>
            <p style={{ whiteSpace: "pre-wrap" }}>{o.description}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>
              {tx("x.familyProducts.offers.termsLine", { terms: o.terms })}
            </p>
            <p>
              {o.price === null
                ? tx("x.familyProducts.offers.priceByAgreement")
                : tx("x.familyProducts.offers.priceLine", { price: o.price })}
            </p>
            <p>
              {o.endsAt
                ? tx("x.familyProducts.offers.periodRange", {
                    start: new Date(o.startsAt).toLocaleString(
                      "ar-SA-u-nu-latn",
                    ),
                    end: new Date(o.endsAt).toLocaleString("ar-SA-u-nu-latn"),
                  })
                : tx("x.familyProducts.offers.periodPermanent", {
                    start: new Date(o.startsAt).toLocaleString(
                      "ar-SA-u-nu-latn",
                    ),
                  })}
            </p>
            {manage ? (
              <>
                <p className="offer-state" data-state={o.state}>
                  {o.state
                    ? known(STATES[o.state])
                    : o.enabled
                      ? txb("x.familyProducts.offers.stateEnabled")
                      : txb("x.familyProducts.offers.stateDisabled")}
                </p>
                <p className="offer-stats" data-testid="offer-stats">
                  {tx("x.familyProducts.offers.statsPrefix")}{" "}
                  <strong>{o.views ?? 0}</strong>{" "}
                  {tx("x.familyProducts.offers.statsMid")}{" "}
                  <strong>{o.orders ?? 0}</strong>{" "}
                  {tx("x.familyProducts.offers.statsSuffix")}
                </p>
                <button
                  className={s.button}
                  disabled={busy}
                  onClick={() => {
                    setStart(localTime(o.startsAt));
                    setEditing(o);
                  }}
                >
                  {txb("x.familyProducts.common.edit")}
                </button>{" "}
                <button
                  className={s.button}
                  disabled={busy}
                  onClick={() => toggle(o)}
                >
                  {o.enabled
                    ? txb("x.familyProducts.offers.disable")
                    : txb("x.familyProducts.offers.enable")}
                </button>
              </>
            ) : (
              <Link
                href={
                  o.productId
                    ? `/products/${o.productId}?offer=${o.id}`
                    : `/producers/${o.producerSlug}`
                }
              >
                {o.productId
                  ? txb("x.familyProducts.offers.orderWithOffer")
                  : txb("x.familyProducts.offers.contactFamily")}
              </Link>
            )}
          </article>
        ))}
      </div>
    </AccountShell>
  );
}
