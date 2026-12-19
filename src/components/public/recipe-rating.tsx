"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import { api } from "@/components/forms/session";
import { StarDefs, Stars, starPath } from "./stars";

/**
 * تقييم الطبخة (طلب المالك 2026-12-19): المتوسط وعدد المقيّمين للجميع، والعضو المسجّل يضغط نجمة من 1 إلى 5
 * ويغيّر تقييمه متى شاء. الكاتب لا يقيّم طبخته، والزائر يرى رابط الدخول.
 */
export function RecipeRating({
  id,
  rating,
  ratingCount,
  myStars,
  signedIn,
  mine,
}: {
  id: string;
  rating: number | null;
  ratingCount: number;
  myStars: number | null;
  signedIn: boolean;
  mine: boolean;
}) {
  const { txb } = useTx();
  const [state, setState] = useState({ rating, ratingCount, myStars });
  const [hover, setHover] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // النجوم تعمل بعد تحميل الصفحة كاملة؛ قبلها لا تستجيب الضغطة فتبدو كأنها لم تُحفظ.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const rate = async (stars: number) => {
    setBusy(true);
    setError("");
    try {
      setState(
        await api(`/api/recipes/${id}/rating`, {
          method: "PUT",
          body: JSON.stringify({ stars }),
          saved: txb("recipes.rate.saved"),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const shown = hover || state.myStars || 0;
  return (
    <section className="recipe-rating no-print" aria-labelledby="recipe-rate">
      <StarDefs />
      <h2 id="recipe-rate">{txb("recipes.rate.title")}</h2>
      <Stars value={state.rating} count={state.ratingCount} size={22} />
      {mine ? (
        <p className="muted">{txb("recipes.rate.own")}</p>
      ) : !signedIn ? (
        <p>
          <Link href="/login">{txb("recipes.rate.login")}</Link>
        </p>
      ) : (
        <>
          <p className="muted">
            {state.myStars
              ? txb("recipes.rate.yours", { stars: state.myStars })
              : txb("recipes.rate.ask")}
          </p>
          <div
            className="recipe-rate-stars"
            role="radiogroup"
            aria-label={txb("recipes.rate.title")}
            onPointerLeave={() => setHover(0)}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={state.myStars === n}
                aria-label={txb("recipes.rate.star", { stars: n })}
                disabled={busy || !ready}
                onPointerEnter={() => setHover(n)}
                onFocus={() => setHover(n)}
                onBlur={() => setHover(0)}
                onClick={() => rate(n)}
              >
                <svg
                  width="34"
                  height="34"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    d={starPath}
                    fill={n <= shown ? "url(#jd-star-gold)" : "#e7d6b8"}
                  />
                </svg>
              </button>
            ))}
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
