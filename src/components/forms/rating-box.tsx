"use client";
import { useEffect, useState } from "react";
import { Stars, starPath } from "@/components/public/stars";
import { api, useSession, useSiteTexts } from "./session";

type View = {
  average: number | null;
  count: number;
  mine: { stars: number; comment: string } | null;
  canRate: boolean;
  oath?: string;
  /** «سبق لك تقييم…» */
  rated?: string;
  /** تقييم بلا طلب (2026-12-13): مرة لكل مقيِّم، و«editing» إن سبق فيُعدَّل. */
  open?: boolean;
  editing?: boolean;
};

/** ملخص التقييم، ونموذج «رأيك مهم؟» لمن تعامل فعليًا. */
export function RatingBox({
  kind,
  target,
  title,
  prompt,
  compact = false,
}: {
  kind: "family" | "product" | "member" | "courier";
  target: string;
  title: string;
  prompt?: string;
  compact?: boolean;
}) {
  const session = useSession();
  const { tx, txb } = useSiteTexts();
  const [view, setView] = useState<View | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [sworn, setSworn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session.ready) return;
    api<View>(`/api/ratings?kind=${kind}&target=${encodeURIComponent(target)}`)
      .then((v) => {
        setView(v);
        // تعامل جديد: تقييم جديد من الصفر. التقييم بلا طلب يُعرض بقيمه للتعديل.
        setStars(v.editing && v.mine ? v.mine.stars : 0);
        setComment(v.editing && v.mine ? v.mine.comment : "");
      })
      .catch(() => setView(null));
  }, [kind, target, session.ready, session.user?.id]);
  if (!view) return null;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!stars) {
      setError(txb("x.orders.rating.needStars"));
      return;
    }
    if (!sworn) {
      setError(txb("x.orders.rating.needOath"));
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const summary = await api<{ average: number | null; count: number }>(
        "/api/ratings",
        {
          method: "PUT",
          saved: "toast.ratingSent",
          body: JSON.stringify({ kind, target, stars, comment, oath: true }),
        },
      );
      // بعد الحفظ يختفي نموذج تقييم الطلب (واحد لكل تعامل)، ويبقى التقييم بلا طلب قابلًا للتعديل.
      setView(
        (v) =>
          v && {
            ...v,
            ...summary,
            mine: { stars, comment },
            canRate: Boolean(v.open),
            editing: Boolean(v.open),
            rated: undefined,
          },
      );
      setSworn(false);
      setMessage(txb("x.orders.rating.saved"));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={`rating-box${compact ? " compact" : ""}`}
      aria-label={title}
    >
      <div className="rating-summary">
        {!compact && <h3>{title}</h3>}
        <Stars value={view.average} count={view.count} />
      </div>
      {message && <p className="rating-ok">{message}</p>}
      {view.rated && !message && (
        <p className="rating-done" role="status">
          ✓ {view.rated}
          {view.mine &&
            ` ${txb("x.orders.rating.mineStars", { n: view.mine.stars })}`}
        </p>
      )}
      {view.canRate && (
        <form onSubmit={submit} className="rating-form">
          {view.open && (
            <p className="rating-open-hint">
              {view.editing ? tx("rating.editHint") : tx("rating.openHint")}
            </p>
          )}
          <fieldset>
            <legend>{prompt ?? txb("x.orders.rating.prompt")}</legend>
            <div className="star-input">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={n <= stars ? "on" : ""}>
                  <input
                    type="radio"
                    name={`stars-${kind}-${target}`}
                    value={n}
                    checked={stars === n}
                    onChange={() => setStars(n)}
                  />
                  <span className="sr-only">
                    {txb("x.orders.rating.starN", { n })}
                  </span>
                  <svg
                    width="30"
                    height="30"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className={`star shine-${n}`}
                  >
                    <path
                      d={starPath}
                      fill={n <= stars ? "url(#jd-star-gold)" : "#e7d6b8"}
                    />
                  </svg>
                </label>
              ))}
            </div>
          </fieldset>
          {!compact && (
            <label className="rating-comment">
              <span className="sr-only">{txb("x.orders.rating.comment")}</span>
              <textarea
                rows={2}
                maxLength={500}
                placeholder={txb("x.orders.rating.comment")}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </label>
          )}
          <label className="rating-oath">
            <input
              type="checkbox"
              required
              checked={sworn}
              onChange={(e) => setSworn(e.target.checked)}
            />
            <span>{view.oath}</span>
          </label>
          <button className="button small" disabled={busy || !sworn}>
            {busy
              ? txb("x.orders.rating.saving")
              : view.editing
                ? tx("rating.edit")
                : txb("x.orders.rating.submit")}
          </button>
          {view.mine && !view.open && (
            <small className="rating-new-deal">
              {tx("x.orders.rating.newDeal")}
            </small>
          )}
          <div aria-live="polite">
            {error && (
              <p role="alert" className="rating-error">
                {error}
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
