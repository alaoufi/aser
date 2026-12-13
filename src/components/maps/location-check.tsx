"use client";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import { useSession } from "@/components/forms/session";
import type { LatLng } from "@/lib/geo";
import { MapView, currentLocation } from "./map-view";
import { LocationPicker, locationLabel, useMyLocation } from "./my-location";

type Result =
  | { covered: true; hasZones: true; zone: string; fee: number | null }
  | { covered: false; hasZones: boolean };

/**
 * العضو يحدد موقعه على الخريطة ونخبره هل هو ضمن نطاق توصيل الأسرة. لا يُطلب إذن الموقع
 * تلقائيًا (قرار المالك 2026-12-04): يظهر فقط عند ضغط «استخدم موقعي الحالي».
 * موقع العميل المحفوظ (2026-12-13): يُفحص به تلقائيًا بلا خريطة، والخريطة لمن لم يحدد موقعه
 * ليثبّته في حسابه، أو لتغييره.
 */
export function LocationCheck({ producerSlug }: { producerSlug: string }) {
  const session = useSession();
  const member = Boolean(session.user);
  const mine = useMyLocation(member);
  const [editing, setEditing] = useState(false);
  const { tx, txb } = useTx();
  const [satellite, setSatellite] = useState(false);
  const [point, setPoint] = useState<LatLng | null>(null);
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function check(p: LatLng) {
    setPoint(p);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await fetch("/api/coverage/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ producer: producerSlug, lat: p[0], lng: p[1] }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || tx("cov.failed"));
      setResult(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // الموقع المحفوظ: فحص تلقائي مرة عند فتح الصفحة.
  const saved = mine.location;
  // biome-ignore lint/correctness/useExhaustiveDependencies: الفحص يتبع الموقع المحفوظ فقط
  useEffect(() => {
    if (saved) check([saved.lat, saved.lng]);
  }, [saved?.lat, saved?.lng]);
  const results = (
    <div aria-live="polite">
      {busy && <p className="coverage-result unknown">{tx("cov.busy")}</p>}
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
        <p className={`coverage-result ${result.hasZones ? "no" : "unknown"}`}>
          {result.hasZones ? tx("cov.outside") : tx("cov.noZones")}
        </p>
      )}
    </div>
  );
  if (member && !mine.ready) return null;
  if (member) {
    const showPicker = editing || !saved;
    return (
      <section className="coverage-check" aria-label={txb("cov.title")}>
        <h3>{tx("cov.title")}</h3>
        {saved && !editing && (
          <p className="my-location-line">
            <span>📍 {tx("myloc.saved", { place: locationLabel(saved) })}</span>
            <button
              type="button"
              className="text-link"
              onClick={() => setEditing(true)}
            >
              {txb("myloc.change")}
            </button>
          </p>
        )}
        {showPicker && (
          <>
            <p className="muted">{tx("myloc.intro")}</p>
            <LocationPicker
              cities={mine.cities}
              initial={saved}
              onSaved={(l) => {
                mine.setLocation(l);
                setEditing(false);
              }}
              onCancel={saved ? () => setEditing(false) : undefined}
            />
          </>
        )}
        {!showPicker && results}
      </section>
    );
  }
  return (
    <section className="coverage-check" aria-label={txb("cov.title")}>
      <h3>{tx("cov.title")}</h3>
      <p className="muted">{tx("cov.intro")}</p>
      <div className="map-tools">
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            currentLocation()
              .then((p) => {
                setFocus(p);
                check(p);
              })
              .catch((e) => setError((e as Error).message))
          }
        >
          {txb("loc.useMine")}
        </button>
        <button
          type="button"
          className="button secondary"
          aria-pressed={satellite}
          onClick={() => setSatellite((v) => !v)}
        >
          {satellite ? txb("loc.street") : txb("loc.satellite")}
        </button>
      </div>
      <MapView
        label={txb("cov.map")}
        marker={point}
        focus={focus}
        focusZoom={16}
        satellite={satellite}
        onPick={check}
      />
      <div aria-live="polite">
        {busy && <p className="coverage-result unknown">{tx("cov.busy")}</p>}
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
    </section>
  );
}
