import { createGunzip, gunzipSync } from "node:zlib";
import { readFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { isIP } from "node:net";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { Reader, type AsnResponse, type CountryResponse } from "mmdb-lib";

/**
 * دولة عنوان IP محليًا من قاعدة DB-IP المجانية (IP to Country Lite، ترخيص CC BY 4.0):
 * تُنزَّل مرة في الشهر إلى الذاكرة (نحو 8.5 ميجابايت)، ولا يُرسل أي عنوان لأي جهة.
 * إن تعذّر التنزيل تبقى الدولة فارغة ولا يتأثر التقرير.
 */
type CountryRecord = CountryResponse;
let reader: Reader<CountryRecord> | null = null;
let loadedAt = 0;
let failedAt = 0;
let loading: Promise<void> | null = null;
const MONTH = 30 * 24 * 3600 * 1000;

async function download(): Promise<Buffer> {
  if (process.env.GEOIP_MMDB_GZ)
    return gunzipSync(await readFile(process.env.GEOIP_MMDB_GZ));
  const now = new Date();
  // أول الشهر قد لا يكون ملف الشهر الجديد منشورًا بعد: يُجرَّب الشهر السابق.
  for (const back of [0, 1]) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1),
    );
    const month = d.toISOString().slice(0, 7);
    const r = await fetch(
      `https://download.db-ip.com/free/dbip-country-lite-${month}.mmdb.gz`,
      { signal: AbortSignal.timeout(30_000) },
    ).catch(() => null);
    if (r?.ok) return gunzipSync(Buffer.from(await r.arrayBuffer()));
  }
  throw new Error("geo database unavailable");
}

async function ensure() {
  const fresh = reader && Date.now() - loadedAt < MONTH;
  const cooling = !reader && Date.now() - failedAt < 3600_000;
  // التنزيل في الإنتاج فقط (أو من ملف محلي GEOIP_MMDB_GZ)؛ الاختبارات والتطوير بلا شبكة خارجية.
  const allowed =
    process.env.GEOIP_MMDB_GZ ||
    (process.env.NODE_ENV === "production" &&
      process.env.GEOIP_DISABLED !== "true");
  if (fresh || cooling || !allowed) return;
  loading ??= download()
    .then((buf) => {
      reader = new Reader<CountryRecord>(buf);
      loadedAt = Date.now();
    })
    .catch(() => {
      failedAt = Date.now();
    })
    .finally(() => {
      loading = null;
    });
  await loading;
}

/** العناوين الخاصة والداخلية لا دولة لها. */
const PRIVATE =
  /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd]|fe80)/i;

/** رمز الدولة (ISO مثل NL) لكل عنوان، أو null إن لم يُعرف (أو كان خاصًا). */
export async function countriesOf(ips: string[]) {
  await ensure();
  const out = new Map<string, string | null>();
  for (const raw of ips) {
    const ip = raw.replace(/^::ffff:/i, "");
    let code: string | null = null;
    try {
      code = PRIVATE.test(ip)
        ? null
        : (reader?.get(ip)?.country?.iso_code ?? null);
    } catch {
      code = null;
    }
    out.set(raw, code);
  }
  return out;
}

/** عنوان بلا بادئة IPv4-mapped، أو null إن كان خاصًا. */
function publicIp(raw: string) {
  const ip = raw.replace(/^::ffff:/i, "");
  return PRIVATE.test(ip) ? null : ip;
}

/**
 * شبكة العنوان (ASN) من DB-IP «IP to ASN Lite» (CC BY 4.0) محليًا كذلك، لمعرفة مركز البيانات من شركة
 * الاتصالات في «مصادر الزوار والمناطق» (9.18.4.8). تُنزَّل شهريًا، ولا يُرسل أي عنوان لأي جهة.
 */
let asnReader: Reader<AsnResponse> | null = null;
let asnLoadedAt = 0;
let asnFailedAt = 0;
let asnLoading: Promise<void> | null = null;

async function downloadAsn(): Promise<Buffer> {
  if (process.env.GEOIP_ASN_MMDB_GZ)
    return gunzipSync(await readFile(process.env.GEOIP_ASN_MMDB_GZ));
  for (const month of recentMonths()) {
    const r = await fetch(
      `https://download.db-ip.com/free/dbip-asn-lite-${month}.mmdb.gz`,
      { signal: AbortSignal.timeout(30_000) },
    ).catch(() => null);
    if (r?.ok) return gunzipSync(Buffer.from(await r.arrayBuffer()));
  }
  throw new Error("asn database unavailable");
}

/** الشهر الحالي ثم السابق (أول الشهر قد لا يكون ملف الشهر الجديد منشورًا بعد). */
function recentMonths() {
  const now = new Date();
  return [0, 1].map((back) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
      .toISOString()
      .slice(0, 7),
  );
}

const downloadsAllowed = (localFile?: string) =>
  Boolean(localFile) ||
  (process.env.NODE_ENV === "production" &&
    process.env.GEOIP_DISABLED !== "true");

async function ensureAsn() {
  const fresh = asnReader && Date.now() - asnLoadedAt < MONTH;
  const cooling = !asnReader && Date.now() - asnFailedAt < 3600_000;
  if (fresh || cooling || !downloadsAllowed(process.env.GEOIP_ASN_MMDB_GZ))
    return;
  asnLoading ??= downloadAsn()
    .then((buf) => {
      asnReader = new Reader<AsnResponse>(buf);
      asnLoadedAt = Date.now();
    })
    .catch(() => {
      asnFailedAt = Date.now();
    })
    .finally(() => {
      asnLoading = null;
    });
  await asnLoading;
}

/** رقم الشبكة واسمها، أو null إن لم تُعرف. */
export async function asnOf(raw: string) {
  await ensureAsn();
  const ip = publicIp(raw);
  if (!ip || !asnReader) return null;
  try {
    const r = asnReader.get(ip);
    return r
      ? {
          number: r.autonomous_system_number,
          name: r.autonomous_system_organization ?? "",
        }
      : null;
  } catch {
    return null;
  }
}

/** للاختبارات: يعيد تحميل قواعد الشبكة من الملفات المحلية في المرة التالية. */
export function resetGeoForTests() {
  asnReader = null;
  asnLoadedAt = 0;
  asnFailedAt = 0;
  saCheckedAt = 0;
  saFailedAt = 0;
}

/**
 * المنطقة والمدينة داخل السعودية من DB-IP «IP to City Lite» (CC BY 4.0). الملف الكامل كبير على ذاكرة التطبيق
 * (حدّها 512 ميجابايت)، فيُقرأ تدفقًا مرة في الشهر ويُحفظ ما يخص السعودية فقط في jdatna.geo_sa_ranges.
 * صيغة السطر: ip_start,ip_end,continent,country,stateprov,city,latitude,longitude
 */
let saCheckedAt = 0;
let saFailedAt = 0;
let saLoading: Promise<void> | null = null;
const SA_MONTH_KEY = "geo:sa-month";

export function parseCityLine(line: string) {
  // الحقول قد تكون بين علامتي تنصيص وفيها فواصل.
  const fields: string[] = [];
  let cur = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      fields.push(cur);
      cur = "";
    } else cur += ch;
  }
  fields.push(cur);
  if (fields.length < 6) return null;
  const [from, to, , country, region, city] = fields;
  if (!isIP(from) || !isIP(to)) return null;
  return { from, to, country, region, city };
}

async function cityStream(month: string): Promise<Readable | null> {
  const local = process.env.GEOIP_CITY_CSV_GZ;
  if (local) return createReadStream(local).pipe(createGunzip());
  const r = await fetch(
    `https://download.db-ip.com/free/dbip-city-lite-${month}.csv.gz`,
    { signal: AbortSignal.timeout(600_000) },
  ).catch(() => null);
  if (!r?.ok || !r.body) return null;
  return Readable.fromWeb(r.body as never).pipe(createGunzip());
}

/** يحدّث نطاقات السعودية إن لم تُحدَّث هذا الشهر. يعمل في الخلفية ولا يُفشل أي طلب. */
async function refreshSaRanges() {
  const { db } = await import("./db");
  const stored = (
    await db().query("SELECT value FROM jdatna.site_settings WHERE key=$1", [
      SA_MONTH_KEY,
    ])
  ).rows[0]?.value as string | undefined;
  const months = process.env.GEOIP_CITY_CSV_GZ ? ["local"] : recentMonths();
  if (stored && (stored === months[0] || stored === months[1])) return;
  for (const month of months) {
    const stream = await cityStream(month);
    if (!stream) continue;
    const rows: string[][] = [];
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    for await (const line of lines) {
      const r = parseCityLine(line);
      if (r?.country === "SA")
        rows.push([r.from, r.to, r.region.slice(0, 60), r.city.slice(0, 80)]);
    }
    if (!rows.length) continue;
    const client = await db().connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM jdatna.geo_sa_ranges");
      for (let i = 0; i < rows.length; i += 2000) {
        const part = rows.slice(i, i + 2000);
        await client.query(
          `INSERT INTO jdatna.geo_sa_ranges(ip_from,ip_to,region,city)
           SELECT a::inet,b::inet,c,d FROM unnest($1::text[],$2::text[],$3::text[],$4::text[]) AS x(a,b,c,d)`,
          [0, 1, 2, 3].map((k) => part.map((p) => p[k])),
        );
      }
      await client.query(
        `INSERT INTO jdatna.site_settings(key,value,updated_at) VALUES($1,$2,now())
         ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,
        [SA_MONTH_KEY, JSON.stringify(month)],
      );
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    return;
  }
  throw new Error("city database unavailable");
}

/** يبدأ التحديث الشهري في الخلفية (مرة كل 6 ساعات على الأكثر يُفحص، ومرة كل 6 ساعات بعد فشل). */
export function ensureSaRanges() {
  const now = Date.now();
  if (saLoading || now - saCheckedAt < 6 * 3600_000) return saLoading;
  if (now - saFailedAt < 6 * 3600_000) return null;
  if (!downloadsAllowed(process.env.GEOIP_CITY_CSV_GZ)) return null;
  saCheckedAt = now;
  saLoading = refreshSaRanges()
    .catch(() => {
      saFailedAt = Date.now();
    })
    .finally(() => {
      saLoading = null;
    });
  return saLoading;
}

/** المنطقة والمدينة لعنوان داخل السعودية (بالإنجليزية كما في القاعدة)، أو null. */
export async function saPlaceOf(raw: string) {
  void ensureSaRanges();
  const ip = publicIp(raw);
  if (!ip) return null;
  const { db } = await import("./db");
  const row = (
    await db().query(
      `SELECT region,city FROM (
         SELECT ip_to,region,city FROM jdatna.geo_sa_ranges
         WHERE ip_from <= $1::inet AND family(ip_from)=family($1::inet)
         ORDER BY ip_from DESC LIMIT 1) r
       WHERE ip_to >= $1::inet`,
      [ip],
    )
  ).rows[0] as { region: string; city: string } | undefined;
  return row ?? null;
}
