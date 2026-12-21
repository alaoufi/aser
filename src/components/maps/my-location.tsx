"use client";
import { askConfirm } from "@/components/public/confirm-host";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTx } from "@/components/site-texts";
import {
  api,
  isFamilyAccount,
  showSaved,
  useSession,
} from "@/components/forms/session";
import type { LatLng } from "@/lib/geo";
import type { City } from "@/lib/types";
import { MapView, currentLocation } from "./map-view";

export type SavedLocation = {
  cityId: string;
  cityName: string;
  regionId: string;
  regionName: string;
  district: string;
  lat: number;
  lng: number;
};

/** «الحي، المدينة، المنطقة» للعرض وللرسالة. */
export const locationLabel = (l: SavedLocation) =>
  [l.district, l.cityName, l.regionName.replace(/^منطقة\s+/, "")]
    .filter(Boolean)
    .join("، ");

/** مكان تحديد الموقع وتعديله في أي وقت: «معلوماتي» (البيانات الشخصية). */
export const MY_LOCATION_HREF = "/me#my-location";

/** رابط خرائط للنقطة المحفوظة (لرسالة المحادثة). */
export const mapsLink = (l: SavedLocation) =>
  `https://maps.google.com/?q=${l.lat.toFixed(6)},${l.lng.toFixed(6)}`;

/** موقع العميل المحفوظ وقائمة المدن (للعضو المسجّل؛ null للزائر). */
export function useMyLocation(enabled = true) {
  const [state, setState] = useState<{
    ready: boolean;
    /** جُلب الموقع فعلًا (لا خطأ): شرط نافذة أول دخول. */
    loaded: boolean;
    location: SavedLocation | null;
    cities: City[];
  }>({ ready: false, loaded: false, location: null, cities: [] });
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api<{ location: SavedLocation | null; cities: City[] }>("/api/me/location")
      .then((d) => live && setState({ ready: true, loaded: true, ...d }))
      .catch(() => live && setState((s) => ({ ...s, ready: true })));
    return () => {
      live = false;
    };
  }, [enabled]);
  return {
    ...state,
    setLocation: (location: SavedLocation | null) =>
      setState((s) => ({ ...s, location })),
  };
}

/**
 * اختيار موقع التوصيل وتثبيته (قرار المالك 2026-12-13): المنطقة ثم المدينة ثم الحي، ونقطة على
 * الخريطة («استخدم موقعي الحالي» أو الضغط على الخريطة)، ثم «حفظ موقعي». يُحفظ في حساب العميل.
 */
export function LocationPicker({
  cities,
  initial,
  onSaved,
  onCancel,
  cancelLabel,
}: {
  cities: City[];
  initial: SavedLocation | null;
  onSaved: (location: SavedLocation) => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const { tx, txb } = useTx();
  const [region, setRegion] = useState(initial?.regionId ?? "");
  const [city, setCity] = useState(initial?.cityId ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [point, setPoint] = useState<LatLng | null>(
    initial ? [initial.lat, initial.lng] : null,
  );
  const [focus, setFocus] = useState<LatLng | null>(point);
  const [satellite, setSatellite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const regions = [
    ...new Map(cities.map((c) => [c.regionId, c.regionName])).entries(),
  ];
  const regionCities = cities.filter((c) => !region || c.regionId === region);
  async function save() {
    setError("");
    if (!city) return setError(tx("myloc.needCity"));
    if (!point) return setError(tx("myloc.needPoint"));
    setBusy(true);
    try {
      const { location } = await api<{ location: SavedLocation }>(
        "/api/me/location",
        {
          method: "PUT",
          saved: false,
          body: JSON.stringify({
            city,
            district,
            lat: point[0],
            lng: point[1],
          }),
        },
      );
      // الرسالة بعد قراءة الموقع المحفوظ من الخادم، بمكانه (بلاغ المالك 2026-12-21).
      showSaved(
        txb("toast.locationSavedAt", { place: locationLabel(location) }),
      );
      onSaved(location);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="my-location-picker">
      <div className="my-location-fields">
        <label>
          <span>{tx("myloc.region")}</span>
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setCity("");
            }}
          >
            <option value="">{txb("myloc.pickRegion")}</option>
            {regions.map(([id, name]) => (
              <option key={id} value={id}>
                {name.replace(/^منطقة\s+/, "")}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{tx("myloc.city")}</span>
          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              const c = cities.find((x) => x.id === e.target.value);
              if (c) setRegion(c.regionId);
            }}
          >
            <option value="">{txb("myloc.pickCity")}</option>
            {regionCities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{tx("myloc.district")}</span>
          <input
            value={district}
            maxLength={80}
            placeholder={txb("myloc.districtHint")}
            onChange={(e) => setDistrict(e.target.value)}
          />
        </label>
      </div>
      <div className="map-tools">
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            currentLocation({
              unsupported: txb("x.widgets.map.unsupported"),
              denied: txb("x.widgets.map.denied"),
            })
              .then((p) => {
                setPoint(p);
                setFocus(p);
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
      <p className="muted">{tx("myloc.mapHint")}</p>
      <MapView
        label={txb("myloc.map")}
        marker={point}
        focus={focus}
        focusZoom={16}
        satellite={satellite}
        onPick={setPoint}
      />
      {error && (
        <p className="coverage-result no" role="alert">
          {error}
        </p>
      )}
      <div className="map-tools">
        <button type="button" className="button" disabled={busy} onClick={save}>
          {busy ? txb("myloc.saving") : txb("myloc.save")}
        </button>
        {onCancel && (
          <button type="button" className="button secondary" onClick={onCancel}>
            {cancelLabel ?? txb("myloc.cancel")}
          </button>
        )}
      </div>
    </div>
  );
}

/** «موقع التوصيل» في «معلوماتي»: المحفوظ مع تغييره وحذفه، أو اختياره لأول مرة. */
export function MyLocationCard() {
  const { tx, txb } = useTx();
  const mine = useMyLocation();
  const [editing, setEditing] = useState(false);
  // رابط «تغيير موقعي» من صفحة المنتج: /me#my-location ينزل إلى البطاقة بعد تحميلها.
  useEffect(() => {
    if (mine.ready && location.hash === "#my-location")
      document.getElementById("my-location")?.scrollIntoView();
  }, [mine.ready]);
  if (!mine.ready) return null;
  const saved = mine.location;
  return (
    <section
      id="my-location"
      className="my-location-card"
      aria-labelledby="my-location-title"
    >
      <h2 id="my-location-title">{tx("myloc.title")}</h2>
      {saved && !editing ? (
        <>
          <p className="my-location-line">
            📍 {tx("myloc.saved", { place: locationLabel(saved) })}
          </p>
          <div className="map-tools">
            <button
              type="button"
              className="button secondary"
              onClick={() => setEditing(true)}
            >
              {txb("myloc.change")}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={async () => {
                if (
                  !(await askConfirm(txb("myloc.deleteConfirm"), {
                    danger: true,
                  }))
                )
                  return;
                await api("/api/me/location", {
                  method: "DELETE",
                  saved: "toast.locationDeleted",
                });
                mine.setLocation(null);
              }}
            >
              {txb("myloc.remove")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">{saved ? "" : tx("myloc.intro")}</p>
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
    </section>
  );
}

const LATER_KEY = "jdatna.myloc.later";
/** صفحات لا تظهر فيها نافذة أول دخول: الدخول والتسجيل، و«معلوماتي» نفسها، ولوحات الأسرة والإدارة. */
const NO_PROMPT = /^\/(login|register|me|admin|dashboard|staff|courier)(\/|$)/;

/**
 * أول ما يدخل العميل يُطلب منه موقع التوصيل (قرار المالك 2026-12-14): شريط أعلى الصفحة فيه اختيار المنطقة
 * والمدينة والحي والنقطة، وتُحفظ في حسابه فيُعدَّل من «معلوماتي» في أي وقت. «لاحقًا» يخفيها
 * حتى الزيارة القادمة. لا تظهر لحساب الأسرة ولا لمن حفظ موقعه.
 */
export function LocationPrompt() {
  const { tx, txb } = useTx();
  const session = useSession();
  const path = usePathname();
  const [later, setLater] = useState(true);
  useEffect(() => {
    try {
      setLater(sessionStorage.getItem(LATER_KEY) === "1");
    } catch {
      setLater(false);
    }
  }, []);
  const user = session.user;
  const wanted =
    !later &&
    user?.role === "customer" &&
    !isFamilyAccount(user) &&
    !NO_PROMPT.test(path ?? "");
  const mine = useMyLocation(wanted);
  const [open, setOpen] = useState(false);
  if (!wanted || !mine.loaded || mine.location) return null;
  const close = () => {
    try {
      sessionStorage.setItem(LATER_KEY, "1");
    } catch {}
    setLater(true);
  };
  // شريط أعلى الصفحة لا يحجبها، ويُفتح فيه الاختيار عند «حدد الآن».
  return (
    <section
      className="location-prompt wrap"
      aria-labelledby="location-prompt-title"
    >
      <h2 id="location-prompt-title">{tx("myloc.promptTitle")}</h2>
      <p className="muted">{tx("myloc.intro")}</p>
      {open ? (
        <LocationPicker
          cities={mine.cities}
          initial={null}
          onSaved={(l) => mine.setLocation(l)}
          onCancel={close}
          cancelLabel={txb("myloc.later")}
        />
      ) : (
        <div className="map-tools">
          <button
            type="button"
            className="button"
            onClick={() => setOpen(true)}
          >
            {txb("myloc.promptOpen")}
          </button>
          <button type="button" className="button secondary" onClick={close}>
            {txb("myloc.later")}
          </button>
        </div>
      )}
    </section>
  );
}
