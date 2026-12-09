import { useCallback, useEffect, useState } from "react";
import { regionOf } from "@/lib/region-of";
import type { LatLng } from "@/lib/geo";
import { api } from "../shared";
import { coverageVerdict, type FulfillmentOptions } from "./order-logic";

/**
 * نطاق توصيل الأسرة في نموذج الطلب (قرارا المالك 2026-12-07 و2026-12-08):
 * يختار العميل منطقته من قائمة الأسرة، ويُوثَّق موقعه آليًا فيُفحص بمناطق الخريطة على الخادم
 * (لا يُحفظ الموقع)، أو بمنطقته الإدارية إن لم تكن للأسرة خريطة.
 */
export function useDeliveryCoverage(c: {
  method: string;
  options?: FulfillmentOptions;
  deliveryAreas: { id: string; label: string; regionId?: string }[];
  hasZones: boolean;
  producerSlug?: string;
}) {
  const { method, deliveryAreas, hasZones, producerSlug } = c;
  const kingdom = c.options?.deliveryScope === "kingdom";
  const [area, setArea] = useState("");
  const [coords, setCoords] = useState<LatLng | null>(null);
  const [areaPicked, setAreaPicked] = useState(false);
  const [zoneStatus, setZoneStatus] = useState<"inside" | "outside" | null>(
    null,
  );
  const onCoords = useCallback((p: LatLng | null) => setCoords(p), []);
  // التوصيل ضمن مناطق الأسرة: يختار العميل منطقته، و«غير موجودة» = اعتذار قبل الإرسال.
  const askArea = method === "delivery" && deliveryAreas.length > 0 && !kingdom;
  // منطقة موقع العميل الإدارية: تختار نطاقه من القائمة إن كان وحيدًا في منطقته.
  const detectedRegion = coords ? regionOf(coords) : null;
  const regionAreas = detectedRegion
    ? deliveryAreas.filter((a) => a.regionId === detectedRegion)
    : [];
  useEffect(() => {
    if (!askArea || areaPicked || regionAreas.length !== 1) return;
    setArea(regionAreas[0].id);
  }, [askArea, areaPicked, regionAreas]);
  // مناطق الخريطة: يُسأل الخادم عن الدبوس.
  useEffect(() => {
    if (method !== "delivery" || !hasZones || !coords || !producerSlug) {
      setZoneStatus(null);
      return;
    }
    let active = true;
    api<{ covered: boolean; hasZones: boolean }>("/api/coverage/check", {
      method: "POST",
      body: JSON.stringify({
        producer: producerSlug,
        lat: coords[0],
        lng: coords[1],
      }),
    })
      .then((r) => {
        if (active) setZoneStatus(r.covered ? "inside" : "outside");
      })
      .catch(() => active && setZoneStatus(null));
    return () => {
      active = false;
    };
  }, [method, hasZones, coords, producerSlug]);
  const { inside, outside } = coverageVerdict({
    method,
    askArea,
    area,
    areaPicked,
    hasZones,
    hasCoords: Boolean(coords),
    detectedRegion,
    regionAreaCount: regionAreas.length,
    zoneStatus,
  });
  return {
    askArea,
    /** الموقع يُحدَّد آليًا إلا في الشحن لكل المملكة. */
    autoLocate: !kingdom,
    area,
    pickArea: (id: string) => {
      setArea(id);
      setAreaPicked(true);
    },
    onCoords,
    inside,
    outside,
  };
}
