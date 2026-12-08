import { api, json } from "@/server/http";
import { clientIp } from "@/server/security-events";
import { countriesOf } from "@/server/geoip";
export const dynamic = "force-dynamic";
/**
 * دولة الزائر من عنوانه (قاعدة DB-IP في ذاكرة الخادم، لا يُرسل العنوان لأي جهة) لعلم الرأس ومعالمه قبل التسجيل
 * (طلب المالك 2026-12-08). لا يُحفظ شيء، ولا يُعاد العنوان نفسه.
 */
export const GET = api(async (request) => {
  const ip = clientIp(request);
  const country = ip
    ? ((await countriesOf([ip]).catch(() => null))?.get(ip) ?? null)
    : null;
  return json({ country });
});
