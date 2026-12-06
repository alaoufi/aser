import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { databaseConfigured, db } from "./db";
import { HttpError } from "./security";
import { clientIp, mask, sourceKey } from "./security-events";
import { rateLimit } from "./auth";
import { BOT } from "./views";

/**
 * «مصادر الزوار والمناطق» (9.18.4.8، طلب المالك 2026-12-06 بعد إعلان تيك توك): لكل زيارة مصدرها
 * ومنطقتها وجهازها ونوع شبكتها وتفاعلها ورحلة التسجيل، لمعرفة الحقيقي من المشكوك فيه والمناطق الأنسب
 * للتسويق. عنوان IP لا يُحفظ: تُستخرج منه الدولة والمنطقة والمدينة ونوع الشبكة ثم يُترك.
 */

// ———————————————— التصنيف (دوال مستقلة للاختبار) ————————————————

/** متصفح التطبيق الذي فُتح فيه الرابط (من نص المتصفح). */
export function inAppOf(ua: string): string | null {
  if (/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)) return "tiktok";
  if (/Snapchat/i.test(ua)) return "snapchat";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
  if (/Twitter/i.test(ua)) return "x";
  if (/WhatsApp/i.test(ua)) return "whatsapp";
  if (/Telegram/i.test(ua)) return "telegram";
  return null;
}

const SOURCE_ALIASES: [RegExp, string][] = [
  [/^(tiktok|tik_tok|tt|tiktok_ads|bytedance)/, "tiktok"],
  [/^(snap|snapchat)/, "snapchat"],
  [/^(ig|insta|instagram)/, "instagram"],
  [/^(fb|facebook|meta)/, "facebook"],
  [/^(x|twitter|tw)$/, "x"],
  [/^(google|gads|adwords)/, "google"],
  [/^(wa|whatsapp)/, "whatsapp"],
  [/^(tg|telegram)/, "telegram"],
  [/^(yt|youtube)/, "youtube"],
];
const REFERRER_HOSTS: [RegExp, string][] = [
  [/(^|\.)tiktok\.com$|(^|\.)tiktokv\.com$/, "tiktok"],
  [/(^|\.)snapchat\.com$/, "snapchat"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|^l\.facebook\.com$/, "facebook"],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "x"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)whatsapp\.com$|^wa\.me$/, "whatsapp"],
  [/^t\.me$|(^|\.)telegram\.org$/, "telegram"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "youtube"],
];
/** معرّفات النقر في روابط الإعلانات المدفوعة. */
const PAID_IDS = [
  "ttclid",
  "sccid",
  "ScCid",
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "twclid",
];

export function sourceOf(input: {
  utmSource?: string | null;
  utmMedium?: string | null;
  referrer?: string | null;
  clickIds?: string[];
  ua: string;
  siteHosts: string[];
  appSource?: boolean;
}) {
  const inApp = inAppOf(input.ua);
  const clicks = input.clickIds ?? [];
  const medium = (input.utmMedium ?? "").toLowerCase();
  const paid =
    clicks.some((c) => PAID_IDS.includes(c)) ||
    /cpc|ppc|paid|ads?$|sponsored/.test(medium);
  let referrerHost: string | null = null;
  try {
    if (input.referrer) {
      const host = new URL(input.referrer).hostname.toLowerCase();
      if (!input.siteHosts.includes(host.replace(/^www\./, "")))
        referrerHost = host.slice(0, 100);
    }
  } catch {}
  const utm = (input.utmSource ?? "").trim().toLowerCase();
  let source: string | null = null;
  if (utm) {
    source = SOURCE_ALIASES.find(([re]) => re.test(utm))?.[1] ?? null;
    source ??= utm.replace(/[^a-z0-9_-]/g, "").slice(0, 30) || "other";
  }
  if (!source && clicks.includes("ttclid")) source = "tiktok";
  if (!source && clicks.some((c) => c.toLowerCase() === "sccid"))
    source = "snapchat";
  if (!source && clicks.includes("fbclid"))
    source = inApp === "instagram" ? "instagram" : "facebook";
  if (!source && clicks.some((c) => ["gclid", "gbraid", "wbraid"].includes(c)))
    source = "google";
  if (!source && referrerHost)
    source =
      REFERRER_HOSTS.find(([re]) => re.test(referrerHost as string))?.[1] ??
      "other";
  if (!source && inApp) source = inApp;
  if (!source && input.appSource) source = "app";
  return { source: source ?? "direct", paid, referrerHost, inApp };
}

export function deviceOf(ua: string) {
  const os = /iPhone|iPad|iPod/i.test(ua)
    ? "ios"
    : /Android/i.test(ua)
      ? "android"
      : /Windows/i.test(ua)
        ? "windows"
        : /Macintosh|Mac OS X/i.test(ua)
          ? "mac"
          : /Linux|CrOS/i.test(ua)
            ? "linux"
            : "other";
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? "tablet"
    : /Mobi|iPhone|iPod|Android/i.test(ua)
      ? "mobile"
      : /Windows|Macintosh|Linux|CrOS/i.test(ua)
        ? "desktop"
        : "other";
  return { device, os } as const;
}

/** مراكز البيانات والخوادم: أقوى علامة على الزائر الآلي (والزائر عبر VPN). */
const HOSTING =
  /amazon|aws|google cloud|google llc|microsoft|azure|digitalocean|ovh|hetzner|contabo|linode|akamai|cloudflare|oracle|alibaba|tencent|huawei cloud|vultr|choopa|m247|leaseweb|scaleway|hostinger|godaddy|datacamp|data ?cent(er|re)|hosting|server|vps|colo|bytedance|tiktok|zscaler|fastly|ionos|kamatera|psychz|quadranet|hivelocity|cdn77|g-core|gcore|datapacket/i;
/** شركات الاتصالات (جوال وألياف) في السعودية والخليج. */
const CARRIERS =
  /saudi telecom|\bstc\b|etihad etisalat|mobily|zain|virgin mobile|lebara|salam|integrated telecom|atheeb|go telecom|bayanat|dawiyat|etisalat|\bdu\b|ooredoo|batelco|omantel|vodafone|orange|t-mobile|verizon|at&t/i;

export function networkOf(name: string | null | undefined) {
  if (!name) return "unknown" as const;
  if (HOSTING.test(name)) return "hosting" as const;
  if (CARRIERS.test(name)) return "mobile" as const;
  return "isp" as const;
}

/** مناطق المملكة الثلاث عشرة بالعربية (من الاسم الإنجليزي في قاعدة DB-IP). */
const REGIONS: [RegExp, string][] = [
  [/riyadh/i, "منطقة الرياض"],
  [/mak+ah|mecca|makkah/i, "منطقة مكة المكرمة"],
  [/eastern|sharqi/i, "المنطقة الشرقية"],
  [/madina|medina/i, "منطقة المدينة المنورة"],
  [/qassim|qaseem|qasim/i, "منطقة القصيم"],
  [/asir|aseer/i, "منطقة عسير"],
  [/tabuk/i, "منطقة تبوك"],
  [/ha'?il|hail/i, "منطقة حائل"],
  [/northern borders|hudud|shamaliyah/i, "منطقة الحدود الشمالية"],
  [/jaz[ai]n|jizan|gizan/i, "منطقة جازان"],
  [/najran/i, "منطقة نجران"],
  [/bah[ae]h|baha/i, "منطقة الباحة"],
  [/jawf|jouf/i, "منطقة الجوف"],
];
export function regionAr(name: string | null | undefined) {
  if (!name) return null;
  return REGIONS.find(([re]) => re.test(name))?.[1] ?? name;
}
const CITIES: [RegExp, string][] = [
  [/^riyadh$/i, "الرياض"],
  [/^jedd?ah$|^jiddah$/i, "جدة"],
  [/^(mecca|makkah)$/i, "مكة المكرمة"],
  [/^(medina|madinah|al madinah)$/i, "المدينة المنورة"],
  [/dammam/i, "الدمام"],
  [/khobar/i, "الخبر"],
  [/dhahran/i, "الظهران"],
  [/^(taif|at taif|ta'if)$/i, "الطائف"],
  [/tabuk/i, "تبوك"],
  [/buraid|buraydah/i, "بريدة"],
  [/unai?zah|onaizah/i, "عنيزة"],
  [/^abha$/i, "أبها"],
  [/khamis/i, "خميس مشيط"],
  [/^ha'?il$/i, "حائل"],
  [/jaz[ai]n|jizan/i, "جازان"],
  [/najran/i, "نجران"],
  [/hofuf|hufuf|ahsa/i, "الأحساء"],
  [/mubarraz/i, "المبرز"],
  [/jubail/i, "الجبيل"],
  [/yanbu/i, "ينبع"],
  [/kharj/i, "الخرج"],
  [/qatif/i, "القطيف"],
  [/hafar/i, "حفر الباطن"],
  [/^arar$/i, "عرعر"],
  [/sakaka/i, "سكاكا"],
  [/bah[ae]h|baha/i, "الباحة"],
  [/qurayyat|qurayat/i, "القريات"],
  [/rabigh/i, "رابغ"],
  [/zulfi/i, "الزلفي"],
  [/majmaah/i, "المجمعة"],
  [/dawadmi/i, "الدوادمي"],
  [/rass/i, "الرس"],
  [/bisha/i, "بيشة"],
  [/sabya/i, "صبيا"],
  [/khafji/i, "الخفجي"],
];
export function cityAr(name: string | null | undefined) {
  if (!name) return null;
  return CITIES.find(([re]) => re.test(name.trim()))?.[1] ?? name;
}

// ———————————————— التسجيل من المتصفح ————————————————

const CLICK_ID = z.string().regex(/^[A-Za-z]{3,10}$/);
const sessionInput = z
  .object({
    id: z.uuid(),
    kind: z.enum(["start", "page", "beat", "step"]),
    path: z.string().max(500).optional(),
    referrer: z.string().max(1000).optional(),
    utmSource: z.string().max(100).optional(),
    utmMedium: z.string().max(100).optional(),
    utmCampaign: z.string().max(100).optional(),
    clickIds: z.array(CLICK_ID).max(10).optional(),
    appSource: z.boolean().optional(),
    webdriver: z.boolean().optional(),
    active: z.number().int().min(0).max(86400).optional(),
    interactions: z.number().int().min(0).max(100000).optional(),
    step: z
      .enum(["signup_opened", "otp_requested", "otp_failed", "registered"])
      .optional(),
    error: z.string().max(300).optional(),
  })
  .strict();

const SITE_HOSTS = ["jdatna.com", "jdtna.sa", "localhost", "127.0.0.1"];
const cleanPath = (p?: string) => {
  const path = (p ?? "/").split("?")[0].split("#")[0];
  return path.startsWith("/") ? path.slice(0, 200) : "/";
};

/** نبضات الجلسة: بدء، وصفحة، وتفاعل، وخطوة تسجيل. لا يرمي على الزائر، ولا يُحفظ IP. */
export async function recordVisitSession(
  request: Request,
  user: SessionUser | null,
  input: unknown,
) {
  if (!databaseConfigured()) return { ok: true };
  const v = sessionInput.safeParse(input);
  if (!v.success) return { ok: false };
  const d = v.data;
  const source = sourceKey(request);
  if (source) {
    const allowed = await rateLimit(`visit-session:${source}`, 120, 60).then(
      () => true,
      () => false,
    );
    if (!allowed) return { ok: true };
  }
  const ua = (request.headers.get("user-agent") ?? "").slice(0, 400);
  const existing = (
    await db().query("SELECT 1 FROM jdatna.visit_sessions WHERE id=$1", [d.id])
  ).rowCount;
  if (!existing) {
    if (d.kind !== "start") return { ok: true };
    const ip = clientIp(request);
    const src = sourceOf({
      utmSource: d.utmSource,
      utmMedium: d.utmMedium,
      referrer: d.referrer,
      clickIds: d.clickIds,
      ua,
      siteHosts: SITE_HOSTS,
      appSource: d.appSource,
    });
    const { device, os } = deviceOf(ua);
    let country: string | null = null,
      region: string | null = null,
      city: string | null = null,
      networkName: string | null = null;
    if (ip) {
      const geo = await import("./geoip");
      const [countries, asn] = await Promise.all([
        geo.countriesOf([ip]).catch(() => null),
        geo.asnOf(ip).catch(() => null),
      ]);
      country = countries?.get(ip) ?? null;
      networkName = asn?.name?.slice(0, 100) || null;
      const place = await geo.saPlaceOf(ip).catch(() => null);
      if (place) {
        country = "SA";
        region = regionAr(place.region);
        city = cityAr(place.city);
      }
    }
    const visitor = mask(user ? `user:${user.id}` : `anon:${ip ?? ""}:${ua}`);
    await db().query(
      `INSERT INTO jdatna.visit_sessions(id,visitor,user_id,day,source,campaign,paid,referrer_host,landing,
         in_app,device,os,country,region,city,network,network_name,automated,active_seconds,interactions)
       VALUES($1,$2,$3,(now() AT TIME ZONE 'Asia/Riyadh')::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT(id) DO NOTHING`,
      [
        d.id,
        visitor,
        user?.id ?? null,
        src.source,
        d.utmCampaign?.trim().slice(0, 100) || null,
        src.paid,
        src.referrerHost,
        cleanPath(d.path),
        src.inApp,
        device,
        os,
        country,
        region?.slice(0, 60) ?? null,
        city?.slice(0, 80) ?? null,
        networkOf(networkName),
        networkName,
        d.webdriver === true || BOT.test(ua),
        d.active ?? 0,
        d.interactions ?? 0,
      ],
    );
    // الاحتفاظ سنة وشهر، ثم يُحذف الأقدم (تنظيف خفيف بين حين وآخر).
    if (Math.random() < 0.01)
      await db()
        .query(
          "DELETE FROM jdatna.visit_sessions WHERE day < (now() AT TIME ZONE 'Asia/Riyadh')::date - 400",
        )
        .catch(() => {});
    return { ok: true };
  }
  const stepColumn = {
    signup_opened: "signup_opened_at",
    otp_requested: "otp_requested_at",
    otp_failed: "otp_failed_at",
    registered: "registered_at",
  } as const;
  const step = d.kind === "step" && d.step ? stepColumn[d.step] : null;
  await db().query(
    `UPDATE jdatna.visit_sessions SET last_seen_at=now(),
       pages=pages+CASE WHEN $2 THEN 1 ELSE 0 END,
       active_seconds=GREATEST(active_seconds,LEAST($3::int,86400)),
       interactions=GREATEST(interactions,LEAST($4::int,100000)),
       user_id=COALESCE(user_id,$5)
       ${step ? `,${step}=COALESCE(${step},now())` : ""}
       ${d.step === "otp_failed" ? ",otp_error=$6" : ""}
     WHERE id=$1 AND last_seen_at > now()-interval '1 day'`,
    [
      d.id,
      d.kind === "page",
      d.active ?? 0,
      d.interactions ?? 0,
      user?.id ?? null,
      ...(d.step === "otp_failed" ? [(d.error ?? "").slice(0, 120)] : []),
    ],
  );
  return { ok: true };
}

// ———————————————— التقرير ————————————————

const reportInput = z
  .object({
    days: z.enum(["1", "7", "30", "90"]).default("7"),
    source: z
      .string()
      .max(30)
      .regex(/^[a-z0-9_-]*$/)
      .default(""),
  })
  .strict();

/**
 * التصنيف (في SQL):
 * - مشكوك فيه: متصفح آلي معلن، أو شبكة مركز بيانات، أو أكثر من 30 جلسة للزائر نفسه في اليوم.
 * - حقيقي متفاعل: غير مشكوك فيه، ولمس الصفحة أو مرّر، أو بقي 10 ثوانٍ فأكثر، أو فتح صفحتين.
 * - خروج سريع: الباقي (شخص فتح الرابط وخرج، أو زائر آلي لا يُعرف).
 */
const CLASS = `CASE
  WHEN s.automated OR s.network='hosting' OR s.burst>30 THEN 'suspicious'
  WHEN s.interactions>0 OR s.active_seconds>=10 OR s.pages>=2 THEN 'real'
  ELSE 'bounce' END`;

export async function adminTraffic(user: SessionUser, input: unknown) {
  if (!can(user, "traffic")) throw new HttpError(403, "لا تملك صلاحية الوصول");
  const { days, source } = reportInput.parse(input);
  // حسابات الإدارة والمشرفين لا تُحسب (زياراتهم للمتابعة لا للتسويق).
  const base = `WITH s AS (
    SELECT v.*,count(*) OVER (PARTITION BY v.visitor,v.day) AS burst
    FROM jdatna.visit_sessions v
    LEFT JOIN jdatna.users u ON u.id=v.user_id
    WHERE v.day > (now() AT TIME ZONE 'Asia/Riyadh')::date - $1::int
      AND NOT COALESCE(u.role='admin' OR cardinality(u.permissions)>0,false)
  ), c AS (
    SELECT s.*,${CLASS} AS class FROM s WHERE ($2='' OR s.source=$2)
  )`;
  const params = [Number(days), source];
  const metrics = `count(*)::int AS sessions,
    count(DISTINCT visitor)::int AS visitors,
    count(*) FILTER (WHERE class='real')::int AS real,
    count(*) FILTER (WHERE class='bounce')::int AS bounce,
    count(*) FILTER (WHERE class='suspicious')::int AS suspicious,
    COALESCE(round(avg(active_seconds) FILTER (WHERE class='real'))::int,0) AS "avgSeconds",
    count(*) FILTER (WHERE signup_opened_at IS NOT NULL)::int AS "signupOpened",
    count(*) FILTER (WHERE otp_requested_at IS NOT NULL)::int AS "otpRequested",
    count(*) FILTER (WHERE otp_failed_at IS NOT NULL)::int AS "otpFailed",
    count(*) FILTER (WHERE registered_at IS NOT NULL)::int AS registered`;
  const group = (key: string, order = "real DESC,sessions DESC", limit = 50) =>
    db()
      .query(
        `${base} SELECT ${key} AS key,${metrics} FROM c GROUP BY 1 ORDER BY ${order} LIMIT ${limit}`,
        params,
      )
      .then((r) => r.rows);
  const [
    totals,
    bySource,
    byRegion,
    byCity,
    byCountry,
    byDevice,
    byInApp,
    byNetwork,
    byCampaign,
    byDay,
    byHour,
    otpErrors,
    sources,
  ] = await Promise.all([
    db()
      .query(`${base} SELECT ${metrics} FROM c`, params)
      .then((r) => r.rows[0]),
    group("source"),
    db()
      .query(
        `${base} SELECT COALESCE(region,'غير معروفة') AS key,${metrics} FROM c WHERE country='SA' GROUP BY 1 ORDER BY real DESC,sessions DESC`,
        params,
      )
      .then((r) => r.rows),
    db()
      .query(
        `${base} SELECT COALESCE(city,'غير معروفة') AS key,${metrics} FROM c WHERE country='SA' GROUP BY 1 ORDER BY real DESC,sessions DESC LIMIT 25`,
        params,
      )
      .then((r) => r.rows),
    group("COALESCE(country,'??')", "sessions DESC", 25),
    group("device||'·'||os", "sessions DESC", 20),
    group("COALESCE(in_app,'browser')", "sessions DESC", 20),
    group("network", "sessions DESC", 10),
    group("COALESCE(campaign,'—')", "sessions DESC", 25),
    db()
      .query(
        `${base} SELECT day::text AS key,${metrics} FROM c GROUP BY 1 ORDER BY 1`,
        params,
      )
      .then((r) => r.rows),
    db()
      .query(
        `${base} SELECT extract(hour FROM started_at AT TIME ZONE 'Asia/Riyadh')::int AS key,${metrics} FROM c GROUP BY 1 ORDER BY 1`,
        params,
      )
      .then((r) => r.rows),
    db()
      .query(
        `${base} SELECT COALESCE(NULLIF(otp_error,''),'غير معروف') AS key,count(*)::int AS n FROM c WHERE otp_failed_at IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
        params,
      )
      .then((r) => r.rows),
    db()
      .query(
        `SELECT DISTINCT source FROM jdatna.visit_sessions WHERE day > (now() AT TIME ZONE 'Asia/Riyadh')::date - 90 ORDER BY 1`,
      )
      .then((r) => r.rows.map((x) => x.source as string)),
  ]);
  return {
    days: Number(days),
    source,
    sources,
    totals,
    bySource,
    byRegion,
    byCity,
    byCountry,
    byDevice,
    byInApp,
    byNetwork,
    byCampaign,
    byDay,
    byHour,
    otpErrors,
  };
}
