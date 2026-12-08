import type { PoolClient } from "pg";
import { db } from "./db";
import { HttpError } from "./security";
import { msg } from "./messages";
import { coordsOf, pointInPolygon, type LatLng } from "../lib/geo";

/**
 * مناطق توصيل الأسرة كما تظهر للعميل في تفاصيل المنتج ونموذج الطلب، ويُفحص بها موقعه عند
 * الطلب (قرار المالك 2026-12-07): قائمة التغطية (منطقة/محافظة/مدينة/مركز/حي) ومناطق الخريطة.
 */
/** regionId: المنطقة الإدارية للنطاق، لمطابقة موقع العميل تلقائيًا بمنطقته (قرار المالك 2026-12-08). */
export type DeliveryArea = { id: string; label: string; regionId?: string };
export type DeliveryCoverage = {
  areas: DeliveryArea[];
  zones: { name: string; points: LatLng[] }[];
};
/** «اختر منطقتي غير موجودة» في نموذج الطلب. */
export const OTHER_AREA = "other";

/** آخر جزأين من مسار التغطية («المدينة / الحي») بلا ملاحظات التصنيف. */
export function shortCoverageLabel(label: string) {
  const parts = label
    .split(" / ")
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith("مدن القائمة السابقة"));
  return parts.slice(-2).join(" / ") || label;
}

/** مناطق الأسرة فقط (لا شجرة التغطية كاملة): استعلامان خفيفان. */
export async function deliveryCoverage(
  producerId: string,
  client?: PoolClient,
): Promise<DeliveryCoverage> {
  if (!/^[0-9a-f-]{36}$/i.test(producerId)) return { areas: [], zones: [] };
  const q = client ?? db();
  // متتابعان: داخل معاملة الطلب لا يُرسل استعلامان معًا على الاتصال نفسه.
  const areas = await q.query(
    `WITH RECURSIVE up AS (
         SELECT pc.node_id AS id,n.parent_id,n.name::text AS label,0 AS depth,n.region_id
           FROM jdatna.producer_coverage pc JOIN jdatna.coverage_nodes n ON n.id=pc.node_id
          WHERE pc.producer_id=$1
         UNION ALL
         SELECT up.id,p.parent_id,p.name||' / '||up.label,up.depth+1,up.region_id
           FROM up JOIN jdatna.coverage_nodes p ON p.id=up.parent_id
          WHERE up.depth<6
       )
       SELECT id,label,region_id AS "regionId" FROM up WHERE parent_id IS NULL
       UNION ALL
       SELECT 'legacy:'||d.city_id,c.name,c.region_id FROM jdatna.delivery_areas d JOIN jdatna.cities c ON c.id=d.city_id
        WHERE d.producer_id=$1 AND NOT EXISTS(SELECT 1 FROM jdatna.producer_coverage pc WHERE pc.producer_id=$1 AND pc.node_id='city:'||d.city_id)
       UNION ALL
       SELECT 'detail:'||d.id::text,concat_ws(' / ',n.name,d.center,d.neighborhood),n.region_id
         FROM jdatna.producer_coverage_details d JOIN jdatna.coverage_nodes n ON n.id=d.city_node_id
        WHERE d.producer_id=$1`,
    [producerId],
  );
  const zones = await q.query(
    "SELECT name,points FROM jdatna.producer_zones WHERE producer_id=$1 ORDER BY position,id",
    [producerId],
  );
  const seen = new Set<string>();
  return {
    areas: (areas.rows as DeliveryArea[])
      .map((a) => ({
        id: a.id,
        label: shortCoverageLabel(a.label),
        regionId: a.regionId,
      }))
      .filter((a) => !seen.has(a.id) && seen.add(a.id))
      .sort((a, b) => a.label.localeCompare(b.label, "ar")),
    zones: zones.rows as DeliveryCoverage["zones"],
  };
}

/** أسماء المناطق للعرض: القائمة ثم مناطق الخريطة، بلا تكرار. */
export function coverageNames(c: DeliveryCoverage) {
  return [
    ...new Set([...c.areas.map((a) => a.label), ...c.zones.map((z) => z.name)]),
  ];
}

/**
 * حكم التغطية: ضمن قائمة الأسرة أو داخل منطقة خريطة = مقبول؛ «منطقتي غير موجودة» أو دبوس خارج
 * كل مناطق الخريطة = خارج التغطية. بلا تغطية معرّفة يبقى التوصيل بالتنسيق مع الأسرة.
 */
export function coverageVerdict(
  c: { areaIds: string[]; zones: LatLng[][] },
  area: string | undefined,
  location: string,
): "ok" | "outside" | "chooseArea" {
  if (!c.areaIds.length && !c.zones.length) return "ok";
  if (area && c.areaIds.includes(area)) return "ok";
  const point = coordsOf(location);
  if (point && c.zones.some((z) => pointInPolygon(point, z))) return "ok";
  if (area === OTHER_AREA) return "outside";
  if (c.areaIds.length) return "chooseArea";
  // مناطق خريطة فقط: الدبوس خارجها يُرفض، والعنوان المكتوب بلا إحداثيات تتحقق منه الأسرة.
  return point ? "outside" : "ok";
}

/** يرفض طلب التوصيل خارج مناطق الأسرة برسالة اعتذار تذكر المنتج والأسرة. */
export async function assertDeliveryCoverage(
  client: PoolClient,
  o: {
    producerId: string;
    productName: string;
    producerName: string;
    area?: string;
    location: string;
  },
) {
  const c = await deliveryCoverage(o.producerId, client);
  const verdict = coverageVerdict(
    { areaIds: c.areas.map((a) => a.id), zones: c.zones.map((z) => z.points) },
    o.area,
    o.location,
  );
  if (verdict === "chooseArea")
    throw new HttpError(400, await msg("order.chooseArea"));
  if (verdict === "outside")
    throw new HttpError(
      400,
      await msg("order.outsideCoverage", {
        product: o.productName,
        family: o.producerName,
      }),
    );
  return c.areas.find((a) => a.id === o.area)?.label ?? null;
}
