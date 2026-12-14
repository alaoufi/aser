"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import { useSession } from "@/components/forms/session";
import { locationLabel, MY_LOCATION_HREF, useMyLocation } from "./my-location";

type Result =
  | { covered: true; hasZones: true; zone: string; fee: number | null }
  | { covered: false; hasZones: boolean };

/**
 * «هل توصل الأسرة لموقعك؟» في صفحة المنتج والأسرة، بلا خريطة (قرار المالك 2026-12-14):
 * يُفحص تلقائيًا بموقع العميل المحفوظ في حسابه. يُحدَّد الموقع ويُعدَّل من «معلوماتي» أو من
 * نافذة أول دخول أو عند الطلب، والزائر يُدعى للدخول.
 */
export function LocationCheck({ producerSlug }: { producerSlug: string }) {
  const session = useSession();
  const member = Boolean(session.user);
  const mine = useMyLocation(member);
  const { tx, txb } = useTx();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saved = mine.location;
  // biome-ignore lint/correctness/useExhaustiveDependencies: الفحص يتبع الموقع المحفوظ فقط
  useEffect(() => {
    if (!saved) return;
    let live = true;
    setBusy(true);
    setError("");
    setResult(null);
    fetch("/api/coverage/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        producer: producerSlug,
        lat: saved.lat,
        lng: saved.lng,
      }),
    })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || tx("cov.failed"));
        if (live) setResult(data);
      })
      .catch((e) => live && setError((e as Error).message))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [saved?.lat, saved?.lng, producerSlug]);
  if (!session.ready || (member && !mine.ready)) return null;
  return (
    <section className="coverage-check" aria-label={txb("cov.title")}>
      <h3>{tx("cov.title")}</h3>
      {!member ? (
        <p className="my-location-line">
          <span>{tx("cov.guestHint")}</span>
          <Link className="text-link" href="/login">
            {tx("cov.login")}
          </Link>
        </p>
      ) : !saved ? (
        <p className="my-location-line">
          <span>{tx("myloc.none")}</span>
          <Link className="text-link" href={MY_LOCATION_HREF}>
            {tx("cov.setLocation")}
          </Link>
        </p>
      ) : (
        <>
          <p className="my-location-line">
            <span>📍 {tx("myloc.saved", { place: locationLabel(saved) })}</span>
            <Link className="text-link" href={MY_LOCATION_HREF}>
              {tx("myloc.change")}
            </Link>
          </p>
          <div aria-live="polite">
            {busy && (
              <p className="coverage-result unknown">{tx("cov.busy")}</p>
            )}
            {error && <p className="coverage-result no">{error}</p>}
            {result?.covered && (
              <p className="coverage-result ok">
                {tx("cov.inside", { zone: result.zone })}
                {result.fee !== null
                  ? tx("cov.fee", { fee: result.fee })
                  : tx("cov.feeAgreed")}
              </p>
            )}
            {result && !result.covered && (
              <p
                className={`coverage-result ${result.hasZones ? "no" : "unknown"}`}
              >
                {result.hasZones ? tx("cov.outside") : tx("cov.noZones")}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
