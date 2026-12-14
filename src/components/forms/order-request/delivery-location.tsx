"use client";
import { useEffect, useState } from "react";
import {
  LocationPicker,
  locationLabel,
  mapsLink,
  type SavedLocation,
  useMyLocation,
} from "@/components/maps/my-location";
import { useTx } from "@/components/site-texts";
import type { LatLng } from "@/lib/geo";
import { s } from "../shared";

/** نص موقع التوصيل في الطلب: «الحي، المدينة، المنطقة — رابط الخرائط». */
export const orderLocationText = (l: SavedLocation) =>
  `${locationLabel(l)} — ${mapsLink(l)}`;

/**
 * موقع التوصيل في طلب العضو (قرار المالك 2026-12-14): يؤكد موقعه المحفوظ أو يعدّله (ويُحفظ في
 * حسابه)، ومن لم يحدد موقعه يحدده هنا مرة واحدة. الموقع المؤكد يُرسل مع الطلب وفي المحادثة.
 */
export function SavedDeliveryLocation({
  onCoords,
  onLocation,
}: {
  onCoords?: (point: LatLng | null) => void;
  onLocation: (location: SavedLocation | null) => void;
}) {
  const { tx, txb } = useTx();
  const mine = useMyLocation();
  const [editing, setEditing] = useState(false);
  const saved = mine.location;
  const confirmed = saved && !editing ? saved : null;
  useEffect(() => {
    onCoords?.(confirmed ? [confirmed.lat, confirmed.lng] : null);
    onLocation(confirmed);
  }, [confirmed, onCoords, onLocation]);
  if (!mine.ready) return <p className={s.muted}>{tx("cov.busy")}</p>;
  return (
    <fieldset className="order-location" data-testid="order-location">
      <legend>{tx("myloc.title")}</legend>
      {confirmed ? (
        <>
          <p className="my-location-line">
            <span>
              📍 {tx("myloc.orderSaved", { place: locationLabel(confirmed) })}
            </span>
            <button
              type="button"
              className="text-link"
              onClick={() => setEditing(true)}
            >
              {txb("myloc.orderEdit")}
            </button>
          </p>
          <input
            type="hidden"
            name="deliveryLocation"
            value={orderLocationText(confirmed)}
          />
          <label className="order-location-confirm">
            <input type="checkbox" name="locationConfirmed" required />
            {tx("myloc.orderConfirm")}
          </label>
        </>
      ) : (
        <>
          <p className={s.muted}>{tx("myloc.orderNone")}</p>
          <LocationPicker
            cities={mine.cities}
            initial={saved}
            onSaved={(l) => {
              mine.setLocation(l);
              setEditing(false);
            }}
            onCancel={saved ? () => setEditing(false) : undefined}
          />
          {/* الطلب لا يُرسل قبل حفظ الموقع: رسالة المتصفح عند «متابعة». */}
          <input
            className="order-location-required"
            aria-hidden="true"
            tabIndex={-1}
            name="deliveryLocation"
            value=""
            required
            onChange={() => {}}
            onInvalid={(e) =>
              e.currentTarget.setCustomValidity(txb("myloc.orderNeedSave"))
            }
          />
        </>
      )}
    </fieldset>
  );
}
