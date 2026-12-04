"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapView } from "@/components/maps/map-view";
import { useTx } from "@/components/site-texts";
import type { LatLng } from "@/lib/geo";
import s from "./account.module.css";

/** رابط خرائط لنص الموقع: الرابط كما هو إن كان https، وإلا بحث بالعنوان. */
export function mapsUrl(location: string) {
  const value = location.trim();
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.toString();
  } catch {}
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(value)
  );
}

/** إحداثيات من نص الموقع (رابط خرائط فيه «خط،طول») إن وُجدت. */
export function coordsOf(location: string): LatLng | null {
  const m = location.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]),
    lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

const linkOf = ([lat, lng]: LatLng) =>
  `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

/** عرض موقع مع رابط «فتح الموقع في الخرائط». */
export function LocationLink({
  label,
  location,
}: {
  label: string;
  location: string;
}) {
  const { txb } = useTx();
  return (
    <p className={s.locationLine}>
      <strong>{label}:</strong>{" "}
      <span style={{ overflowWrap: "anywhere" }}>{location}</span>{" "}
      <a href={mapsUrl(location)} target="_blank" rel="noopener noreferrer">
        {txb("loc.open")}
      </a>
    </p>
  );
}

/**
 * حقل موقع: خريطة داخلية (OpenStreetMap، أو صور القمر الصناعي) يضع فيها العميل الدبوس على
 * مكانه دون إذن ولا خروج من الموقع (قرار المالك 2026-12-04)، أو موقعه الحالي بضغطة، أو يكتب
 * العنوان. يُحفظ رابط خرائط بالإحداثيات فيفتحه المندوب والأسرة للملاحة.
 */
export function LocationInput({
  name,
  label,
  hint,
  defaultValue,
  required,
  autoLocate = false,
}: {
  name: string;
  label: string;
  hint: string;
  defaultValue?: string | null;
  required?: boolean;
  /** يحدد الموقع تلقائيًا عند فتح النموذج إن كان الحقل فارغًا (ويبقى قابلًا للتعديل). */
  autoLocate?: boolean;
}) {
  const { tx, txb } = useTx();
  const [value, setValue] = useState(defaultValue ?? "");
  const [state, setState] = useState("");
  const [satellite, setSatellite] = useState(false);
  const pin = useMemo(() => coordsOf(value), [value]);
  // الخريطة تنتقل إلى الدبوس عند فتح النموذج أو تحديد الموقع، لا عند كل ضغطة عليها.
  const [focus, setFocus] = useState<LatLng | null>(() =>
    coordsOf(defaultValue ?? ""),
  );
  const tried = useRef(false);
  useEffect(() => {
    if (!autoLocate || tried.current || (defaultValue ?? "").trim()) return;
    tried.current = true;
    locate(true);
  }, [autoLocate]);
  function locate(auto = false) {
    if (!navigator.geolocation) {
      setState(tx("loc.noGeo"));
      return;
    }
    setState(tx("loc.locating"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here: LatLng = [p.coords.latitude, p.coords.longitude];
        // لا يُستبدل ما كتبه المستخدم بنفسه أثناء التحديد التلقائي.
        setValue((v) => (auto && v.trim() ? v : linkOf(here)));
        setFocus(here);
        setState(auto ? tx("loc.autoDone") : tx("loc.done"));
      },
      () => setState(tx("loc.failed")),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  return (
    <div className={s.field}>
      <label htmlFor={"loc-" + name}>{label}</label>
      <textarea
        id={"loc-" + name}
        name={name}
        rows={2}
        data-label={label}
        maxLength={1000}
        minLength={required ? 5 : undefined}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-describedby={"loc-hint-" + name}
      />
      <small id={"loc-hint-" + name}>{hint}</small>
      <div className={s.actions}>
        <button
          type="button"
          className={s.buttonSecondary}
          onClick={() => locate()}
        >
          {txb("loc.useMine")}
        </button>
        <button
          type="button"
          className={s.buttonSecondary}
          aria-pressed={satellite}
          onClick={() => setSatellite((v) => !v)}
        >
          {satellite ? txb("loc.street") : txb("loc.satellite")}
        </button>
        {value.trim().length >= 5 && (
          <a href={mapsUrl(value)} target="_blank" rel="noopener noreferrer">
            {txb("loc.preview")}
          </a>
        )}
      </div>
      <MapView
        label={txb("loc.map")}
        marker={pin}
        focus={focus}
        focusZoom={17}
        satellite={satellite}
        onPick={(point) => {
          setValue(linkOf(point));
          setState(tx("loc.picked"));
        }}
      />
      <small>{tx("loc.mapHint")}</small>
      <p role="status" aria-live="polite" className={s.muted}>
        {state}
      </p>
    </div>
  );
}
