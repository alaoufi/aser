"use client";
import { useEffect, useRef, useState } from "react";
import { api, useSession } from "@/components/forms/session";
import { useTx } from "@/components/site-texts";
import { starPath } from "@/components/public/stars";
import type { PendingReceipt } from "@/server/order-receipts";
import { RECEIPT_DONE_EVENT, RECEIPT_EVENT } from "./order-receipt-event";

/** الطلبات التي أغلق المستخدم سؤالها في هذه الجلسة: لا تُعرض منبثقة مرة أخرى حتى الجلسة التالية. */
const DISMISSED = "jdatna:receipts-dismissed";
const dismissed = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(DISMISSED) || "[]");
  } catch {
    return [];
  }
};

/**
 * «هل تم إنجاز الطلب؟» (قرار المالك 2026-11-29): بعد اتفاق الطلب يظهر للعميل والأسرة مرة في كل
 * دخول، مدة 3 أيام. «تم» يفتح «قيّم طلبك» مباشرة، وأقل من 5 نجوم يسأل «ما الذي لم يعجبك؟»،
 * و5 نجوم «ما الذي أعجبك؟» (اختياري).
 * «لم يتم» يؤجل السؤال إلى اليوم التالي ويُبلغ الطرف الآخر. كل النصوص من «نصوص الموقع».
 * تحديث 2026-11-30: يفتح أيضًا من زر بطاقة الطلب في المحادثة (RECEIPT_EVENT)، ومن رابط
 * التذكير اليومي (?receipt=<الطلب>)، ولو كان مؤجلًا أو مغلقًا.
 */
export function OrderReceipt() {
  const { user } = useSession();
  const { tx, txb } = useTx();
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<PendingReceipt[]>([]);
  const [oath, setOath] = useState("");
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [sworn, setSworn] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = items[0];

  useEffect(() => {
    if (!user) return;
    const load = (only?: string) =>
      api<{ items: PendingReceipt[] }>("/api/me/receipts")
        .then((r) => {
          const hidden = dismissed();
          setItems(
            only
              ? r.items.filter((p) => p.orderId === only)
              : r.items.filter(
                  (p) => !p.snoozed && !hidden.includes(p.orderId),
                ),
          );
        })
        .catch(() => null);
    load(new URLSearchParams(window.location.search).get("receipt") ?? "");
    const open = (e: Event) => load(String((e as CustomEvent).detail));
    window.addEventListener(RECEIPT_EVENT, open);
    return () => window.removeEventListener(RECEIPT_EVENT, open);
  }, [user]);

  // نص القسم من التقييم نفسه، حين يصل إلى خطوة التقييم.
  const rateTarget = item?.confirmedAt ? item.rate[0] : undefined;
  const rateQuery = rateTarget
    ? `kind=${rateTarget.kind}&target=${rateTarget.target}`
    : "";
  useEffect(() => {
    if (!rateQuery) return;
    api<{ oath?: string }>(`/api/ratings?${rateQuery}`)
      .then((v) => setOath(v.oath ?? ""))
      .catch(() => setOath(""));
  }, [rateQuery]);

  useEffect(() => {
    const d = dialog.current;
    if (item && d && !d.open) d.showModal?.();
  }, [item]);

  function next() {
    window.dispatchEvent(new Event(RECEIPT_DONE_EVENT));
    setStars(0);
    setComment("");
    setSworn(false);
    setError("");
    setItems((all) => {
      const rest = all.slice(1);
      if (!rest.length) dialog.current?.close();
      return rest;
    });
  }

  async function answer(done: boolean) {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api<PendingReceipt>("/api/me/receipts", {
        method: "POST",
        body: JSON.stringify({ orderId: item.orderId, done }),
      });
      if (done && saved.rate.length)
        setItems((all) => [saved, ...all.slice(1)]);
      else if (done) next();
      else {
        setNote(tx("receipt.notYetSaved"));
        setTimeout(() => {
          setNote("");
          next();
        }, 2200);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function sendRating(e: React.FormEvent) {
    e.preventDefault();
    if (!item || !stars) return;
    setBusy(true);
    setError("");
    try {
      // تقييم واحد للطلب: يُحفظ للأسرة والمنتج معًا (والأسرة تقيّم العميل).
      for (const r of item.rate)
        await api("/api/ratings", {
          method: "PUT",
          body: JSON.stringify({
            kind: r.kind,
            target: r.target,
            stars,
            comment: comment.trim(),
            oath: true,
          }),
        });
      setNote(tx("receipt.thanks"));
      setTimeout(() => {
        setNote("");
        next();
      }, 1500);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!item) return null;
  const close = () => {
    try {
      sessionStorage.setItem(
        DISMISSED,
        JSON.stringify([...dismissed(), ...items.map((p) => p.orderId)]),
      );
    } catch {
      // بلا تخزين الجلسة: يعود في الصفحة التالية، والزر في المحادثة متاح دائمًا.
    }
    dialog.current?.close();
    setItems([]);
  };
  return (
    <dialog
      ref={dialog}
      className="order-receipt"
      aria-labelledby="order-receipt-title"
      onCancel={close}
    >
      <div className="order-receipt-card">
        <button
          type="button"
          className="order-receipt-close"
          aria-label={txb("receipt.close")}
          onClick={close}
        >
          ×
        </button>
        <p className="order-receipt-item">
          {tx("receipt.body", {
            product: item.productName,
            other: item.otherName,
          })}
        </p>
        {note ? (
          <p className="order-receipt-note" role="status">
            {/* علامة نجاح تُرسم مع نقاط ذهبية (نمطا Copy Button وLike Burst من UI Moments، MIT). */}
            <span className="order-receipt-check" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="44"
                height="44"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10.5" />
                <path d="M7 12.5l3.2 3.2L17 9" />
              </svg>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                <i
                  key={i}
                  style={{ "--a": `${i * 45}deg` } as React.CSSProperties}
                />
              ))}
            </span>
            {note}
          </p>
        ) : !item.confirmedAt ? (
          <>
            <h2 id="order-receipt-title">
              {item.side === "customer"
                ? tx("receipt.title")
                : tx("receipt.titleFamily")}
            </h2>
            <div className="order-receipt-actions">
              <button
                type="button"
                className="button"
                disabled={busy}
                // biome-ignore lint/a11y/noAutofocus: يبدأ التركيز على «تم» لا على زر الإغلاق.
                autoFocus
                onClick={() => answer(true)}
              >
                {item.side === "customer"
                  ? txb("receipt.done")
                  : txb("receipt.doneFamily")}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => answer(false)}
              >
                {item.side === "customer"
                  ? txb("receipt.notYet")
                  : txb("receipt.notYetFamily")}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={sendRating}>
            <h2 id="order-receipt-title">
              {item.side === "customer"
                ? tx("receipt.rateTitle")
                : tx("receipt.rateTitleFamily", { other: item.otherName })}
            </h2>
            <fieldset className="star-input order-receipt-stars">
              <legend className="sr-only">{tx("receipt.rateTitle")}</legend>
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= stars ? "on" : ""}>
                  <input
                    type="radio"
                    name="receipt-stars"
                    value={n}
                    checked={stars === n}
                    onChange={() => setStars(n)}
                  />
                  <span className="sr-only">{n} / 5</span>
                  <svg
                    width="40"
                    height="40"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      d={starPath}
                      fill={n <= stars ? "#d4a33a" : "#e7d6b8"}
                    />
                  </svg>
                </label>
              ))}
            </fieldset>
            {/* أقل من 5: «ما الذي لم يعجبك؟» مطلوب. و5 نجوم: «ما الذي أعجبك؟» اختياري (طلب المالك). */}
            {stars > 0 && (
              <label className="order-receipt-why">
                <span>
                  {stars < 5 ? tx("receipt.whatWrong") : tx("receipt.whatGood")}
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  required={stars < 5}
                  placeholder={
                    stars < 5
                      ? txb("receipt.whatWrongHint")
                      : txb("receipt.whatGoodHint")
                  }
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </label>
            )}
            {oath && stars > 0 && (
              <label className="rating-oath">
                <input
                  type="checkbox"
                  required
                  checked={sworn}
                  onChange={(e) => setSworn(e.target.checked)}
                />
                <span>{oath}</span>
              </label>
            )}
            <button
              type="submit"
              className="button"
              disabled={busy || !stars || (Boolean(oath) && !sworn)}
            >
              {busy ? txb("receipt.sending") : txb("receipt.send")}
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="order-receipt-error">
            {error}
          </p>
        )}
      </div>
    </dialog>
  );
}
