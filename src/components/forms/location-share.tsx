"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapView } from "@/components/maps/map-view";
import { useTx } from "@/components/site-texts";
import { coordsOf, type LatLng } from "@/lib/geo";
export { coordsOf };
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
  onCoords,
}: {
  name: string;
  label: string;
  hint: string;
  defaultValue?: string | null;
  required?: boolean;
  /**
   * يحدد الموقع تلقائيًا عند ظهور الخانة فارغة (قرار المالك 2026-12-08: «يوثق المكان بشكل آلي» عند اختيار التوصيل
   * في الطلب). يظهر إذن المتصفح بعد ضغطة العميل على «توصيل»، فلا يُطلب عند فتح الصفحة.
   */
  autoLocate?: boolean;
  /** إحداثيات الموقع كلما تغيّر (أو null إن كان عنوانًا مكتوبًا). */
  onCoords?: (point: LatLng | null) => void;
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
  useEffect(() => {
    onCoords?.(pin);
  }, [pin, onCoords]);
  // لا يُطلب إذن الموقع عند فتح الصفحة (قرار المالك 2026-12-04): عند ضغط الزر، أو عند اختيار «توصيل» في الطلب.
  const autoTried = useRef(false);
  useEffect(() => {
    if (!autoLocate || autoTried.current || value.trim()) return;
    autoTried.current = true;
    locate();
    // biome-ignore lint/correctness/useExhaustiveDependencies: مرة واحدة عند الظهور
  }, [autoLocate]);
  function locate() {
    if (!navigator.geolocation) {
      setState(tx("loc.noGeo"));
      return;
    }
    setState(tx("loc.locating"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here: LatLng = [p.coords.latitude, p.coords.longitude];
        setValue(linkOf(here));
        setFocus(here);
        setState(tx("loc.done"));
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
        <button type="button" className={s.buttonSecondary} onClick={locate}>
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
