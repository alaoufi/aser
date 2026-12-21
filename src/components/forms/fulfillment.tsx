"use client";
import { useEffect, useState } from "react";
import { api, Message, s, showSaved } from "./shared";
import { LocationInput } from "./location-share";
import { useTx } from "@/components/site-texts";

type State = {
  pickup: boolean;
  delivery: boolean;
  pickupLocation: string | null;
  locationPublic: boolean;
  /** الموقع مقترح من بيانات التسجيل ولم يُحفظ هنا بعد (2026-12-21). */
  fromRegistration?: boolean;
};

/** طرق التسليم في لوحة الأسرة: تسليم مباشر، أو توصيل، أو كلاهما. تظهر للعميل عند الطلب. */
export function FulfillmentCard() {
  const { tx, txb } = useTx();
  const [state, setState] = useState<State | null>(null),
    [pickup, setPickup] = useState(false),
    [delivery, setDelivery] = useState(false),
    [locationPublic, setLocationPublic] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    // تعذر التحميل (جلسة منتهية أو انقطاع): لا تظهر البطاقة بدل رسالة خطأ.
    [failed, setFailed] = useState(false);
  useEffect(() => {
    api<State>("/api/producer/fulfillment")
      .then((v) => {
        setState(v);
        setPickup(v.pickup);
        setDelivery(v.delivery);
        setLocationPublic(Boolean(v.locationPublic));
      })
      .catch(() => setFailed(true));
  }, []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!pickup && !delivery) {
      setError(txb("x.familyProfile.fulfillment.error.pickOne"));
      return;
    }
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const saved = await api<State>("/api/producer/fulfillment", {
        method: "PUT",
        saved: false,
        body: JSON.stringify({
          pickup,
          delivery,
          pickupLocation: String(f.get("pickupLocation") ?? "").trim() || null,
          locationPublic,
        }),
      });
      setState(saved);
      // الرسالة بعد قراءة ما حُفظ فعلًا من الخادم: هل حُفظ موقع الأسرة معه (بلاغ المالك 2026-12-21).
      const done = saved.pickupLocation
        ? txb("x.familyProfile.fulfillment.savedWithLocation")
        : txb("x.familyProfile.fulfillment.saved");
      setSuccess(done);
      showSaved(done);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (failed) return null;
  return (
    <section
      className={s.card}
      aria-label={txb("x.familyProfile.fulfillment.title")}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h2>{txb("x.familyProfile.fulfillment.title")}</h2>
      <p className={s.muted}>{tx("x.familyProfile.fulfillment.hint")}</p>
      <Message error={error} success={success} />
      {state && (
        <form className={s.form} onSubmit={save}>
          <fieldset>
            <legend>{txb("x.familyProfile.fulfillment.legend")}</legend>
            <div className={s.checks}>
              <label>
                <input
                  type="checkbox"
                  checked={pickup}
                  onChange={(e) => setPickup(e.target.checked)}
                />
                {txb("x.familyProfile.fulfillment.pickup")}
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={delivery}
                  onChange={(e) => setDelivery(e.target.checked)}
                />
                {txb("x.familyProfile.fulfillment.delivery")}
              </label>
            </div>
          </fieldset>
          {state.fromRegistration && (
            <p className={s.notice}>
              {tx("x.familyProfile.fulfillment.fromRegistration")}
            </p>
          )}
          <LocationInput
            name="pickupLocation"
            label={txb("x.familyProfile.fulfillment.locationLabel")}
            hint={
              pickup
                ? txb("x.familyProfile.fulfillment.locationHintPickup")
                : txb("x.familyProfile.fulfillment.locationHintDelivery")
            }
            defaultValue={state.pickupLocation}
            required={pickup}
          />
          <fieldset>
            <legend>{txb("x.familyProfile.fulfillment.publicLegend")}</legend>
            <div className={s.checks}>
              <label>
                <input
                  type="radio"
                  name="locationPublic"
                  checked={locationPublic}
                  onChange={() => setLocationPublic(true)}
                />
                {txb("x.familyProfile.fulfillment.publicYes")}
              </label>
              <label>
                <input
                  type="radio"
                  name="locationPublic"
                  checked={!locationPublic}
                  onChange={() => setLocationPublic(false)}
                />
                {txb("x.familyProfile.fulfillment.publicNo")}
              </label>
            </div>
          </fieldset>
          <button className={s.button} disabled={busy}>
            {busy
              ? txb("x.familyProfile.common.saving")
              : txb("x.familyProfile.fulfillment.save")}
          </button>
        </form>
      )}
    </section>
  );
}
