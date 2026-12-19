"use client";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import { api, Message, s } from "./shared";
type State = { day: string; notCookingToday: boolean };
export function CookingAvailability() {
  const { tx, txb } = useTx();
  const [state, setState] = useState<State | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    api<State>("/api/producer/availability")
      .then(setState)
      .catch((e) => setError(e.message));
  }, []);
  async function toggle() {
    if (!state) return;
    setBusy(true);
    setError("");
    try {
      setState(
        await api<State>("/api/producer/availability", {
          method: "PUT",
          saved: "toast.availabilitySaved",
          body: JSON.stringify({ notCookingToday: !state.notCookingToday }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={s.card}
      aria-label={txb("x.familyProducts.cooking.title")}
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <h2>{txb("x.familyProducts.cooking.title")}</h2>
      <Message error={error} />
      {state ? (
        <>
          <p>
            {tx("x.familyProducts.cooking.timezone")} <bdi>{state.day}</bdi>
          </p>
          <p role="status">
            {state.notCookingToday
              ? tx("x.familyProducts.cooking.statusOff")
              : tx("x.familyProducts.cooking.statusOn")}
          </p>
          <p>{tx("x.familyProducts.cooking.note")}</p>
          <button
            type="button"
            className={s.button}
            disabled={busy}
            onClick={toggle}
          >
            {busy
              ? txb("x.familyProducts.common.saving")
              : state.notCookingToday
                ? txb("x.familyProducts.cooking.enableButton")
                : txb("x.familyProducts.cooking.disableButton")}
          </button>
        </>
      ) : (
        !error && <p role="status">{tx("x.familyProducts.cooking.loading")}</p>
      )}
    </section>
  );
}
