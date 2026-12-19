"use client";
import { useEffect, useState } from "react";
import { api, Message, s } from "./shared";
import { useTx } from "@/components/site-texts";

type State = {
  showPhone: boolean;
  showWhatsapp: boolean;
  phone: string;
  whatsapp: string | null;
};

/** ظهور بيانات التواصل للعملاء: الجوال وواتساب، كلٌّ على حدة. المحادثة داخل الموقع تبقى متاحة. */
export function ContactVisibilityCard() {
  const { tx, txb } = useTx();
  const [state, setState] = useState<State | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    // تعذر التحميل (جلسة منتهية أو انقطاع): لا تظهر البطاقة بدل رسالة خطأ.
    [failed, setFailed] = useState(false);
  useEffect(() => {
    api<State>("/api/producer/contact")
      .then(setState)
      .catch(() => setFailed(true));
  }, []);
  async function save(next: Pick<State, "showPhone" | "showWhatsapp">) {
    const before = state;
    // يظهر الاختيار فورًا، ويعود كما كان إن تعذر الحفظ.
    setState((v) => v && { ...v, ...next });
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      setState(
        await api<State>("/api/producer/contact", {
          method: "PUT",
          saved: "toast.contactSaved",
          body: JSON.stringify(next),
        }),
      );
      setSuccess(txb("x.familyProfile.contact.saved"));
    } catch (e) {
      setState(before);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (failed) return null;
  return (
    <section
      className={s.card}
      aria-label={txb("x.familyProfile.contact.title")}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h2>{txb("x.familyProfile.contact.title")}</h2>
      <p className={s.muted}>{tx("x.familyProfile.contact.hint")}</p>
      <Message error={error} success={success} />
      {state && (
        <fieldset aria-busy={busy}>
          <legend className="sr-only">
            {txb("x.familyProfile.contact.legend")}
          </legend>
          <div className={s.checks}>
            <label>
              <input
                type="checkbox"
                checked={state.showWhatsapp}
                onChange={(e) =>
                  save({
                    showPhone: state.showPhone,
                    showWhatsapp: e.target.checked,
                  })
                }
              />
              {txb("x.familyProfile.contact.whatsapp")}{" "}
              <bdi dir="ltr">{state.whatsapp || state.phone}</bdi>
            </label>
            <label>
              <input
                type="checkbox"
                checked={state.showPhone}
                onChange={(e) =>
                  save({
                    showPhone: e.target.checked,
                    showWhatsapp: state.showWhatsapp,
                  })
                }
              />
              {txb("x.familyProfile.contact.phone")}{" "}
              <bdi dir="ltr">{state.phone}</bdi>
            </label>
          </div>
          {!state.whatsapp && (
            <small>{tx("x.familyProfile.contact.whatsappNote")}</small>
          )}
        </fieldset>
      )}
    </section>
  );
}
