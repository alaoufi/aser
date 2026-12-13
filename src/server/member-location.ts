import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { inSaudiBounds } from "../lib/geo";
import { db } from "./db";
import { HttpError } from "./security";

/**
 * موقع العميل المحفوظ للتوصيل (قرار المالك 2026-12-13): يحدده مرة في «معلوماتي» أو من المحادثة،
 * فتفحص صفحة المنتج التوصيل تلقائيًا بلا خريطة. خاص بصاحبه، ولا يظهر لغيره إلا إن أرسله بنفسه.
 */
export type MemberLocation = {
  cityId: string;
  cityName: string;
  regionId: string;
  regionName: string;
  district: string;
  lat: number;
  lng: number;
};

export async function myLocation(
  user: SessionUser,
): Promise<MemberLocation | null> {
  return (
    (
      await db().query(
        `SELECT m.city_id AS "cityId",c.name AS "cityName",c.region_id AS "regionId",r.name AS "regionName",
                m.district,m.lat,m.lng
           FROM jdatna.member_locations m JOIN jdatna.cities c ON c.id=m.city_id
           JOIN jdatna.regions r ON r.id=c.region_id
          WHERE m.user_id=$1`,
        [user.id],
      )
    ).rows[0] ?? null
  );
}

const input = z
  .object({
    city: z.string().min(1).max(80),
    district: z.string().trim().max(80).default(""),
    lat: z.number().finite(),
    lng: z.number().finite(),
  })
  .strict();

export async function saveMyLocation(user: SessionUser, body: unknown) {
  const v = input.parse(body);
  if (!inSaudiBounds([v.lat, v.lng]))
    throw new HttpError(400, "الموقع المختار خارج المملكة");
  const city = (
    await db().query("SELECT 1 FROM jdatna.cities WHERE id=$1", [v.city])
  ).rowCount;
  if (!city) throw new HttpError(400, "اختر المدينة من القائمة");
  await db().query(
    `INSERT INTO jdatna.member_locations(user_id,city_id,district,lat,lng,updated_at) VALUES($1,$2,$3,$4,$5,now())
     ON CONFLICT (user_id) DO UPDATE SET city_id=$2,district=$3,lat=$4,lng=$5,updated_at=now()`,
    [user.id, v.city, v.district, v.lat, v.lng],
  );
  return myLocation(user);
}

export async function clearMyLocation(user: SessionUser) {
  await db().query("DELETE FROM jdatna.member_locations WHERE user_id=$1", [
    user.id,
  ]);
  return null;
}
