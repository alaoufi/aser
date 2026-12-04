import { z } from "zod";
import type { SessionUser } from "../lib/types";
import {
  SMS_PROVIDERS,
  type SmsConfig,
  parseExtra,
  presetOf,
  safeSmsUrl,
} from "../lib/sms-providers";
import { db, databaseConfigured } from "./db";
import { decryptDocument, encryptDocument, HttpError } from "./security";
import { sendSms } from "./sms";

/**
 * حساب الرسائل النصية الخاص بالموقع في «الإعدادات» (قرار المالك 2026-12-01): المزوّد وكل تجهيزاته
 * (رابط الواجهة، والمفتاح وطريقته، وصيغة الطلب، وأسماء الحقول، وصيغة الجوال، وعلامة النجاح) تُعدَّل من
 * اللوحة بلا تدخل برمجي. قوالب جاهزة لتقنيات ويونيفونك ومسجات، و«مخصص» لأي شركة.
 * - المفتاح يُحفظ مشفّرًا (AES-256-GCM بمفتاح DOCUMENT_ENCRYPTION_KEY)، ولا يُرجع أبدًا؛ آخر 4 أحرف فقط.
 * - بلا حساب في اللوحة (أو إن تعذّر فك تشفيره) يبقى إعداد الخادم (/etc/jdatna) كما هو.
 * - للمدير العام وحده.
 */
const KEY_CONFIG = "sms.config";
const KEY_SENDER = "sms.sender"; // 9.18.3.9: اسم المرسل لتقنيات قبل التجهيزات الكاملة.
const KEY_TOKEN = "sms.token";
const KEY_HINT = "sms.tokenHint";
const KEYS = [KEY_CONFIG, KEY_SENDER, KEY_TOKEN, KEY_HINT];
/** علامة «استعمل مفتاح الخادم» (طلب المالك 2026-12-04: «ما أعرف API»): لا مفتاح محفوظ في القاعدة. */
const SERVER_KEY = "@server";
/** الخادم مربوط بتقنيات بمفتاح، فيمكن لحساب اللوحة استعماله. */
const serverKeyAvailable = () =>
  process.env.SMS_PROVIDER === "taqnyat" &&
  Boolean(process.env.SMS_WEBHOOK_TOKEN?.trim());

const encryptionKey = () => {
  const hex = process.env.DOCUMENT_ENCRYPTION_KEY ?? "";
  if (!/^[a-f0-9]{64}$/i.test(hex))
    throw new HttpError(503, "مفتاح التشفير غير مضبوط على الخادم");
  return Buffer.from(hex, "hex");
};

async function stored() {
  const rows = (
    await db().query(
      "SELECT key,value FROM jdatna.site_settings WHERE key=ANY($1)",
      [KEYS],
    )
  ).rows as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  let config: SmsConfig | null = null;
  try {
    const raw = get(KEY_CONFIG);
    if (raw) config = { ...presetOf("custom"), ...JSON.parse(raw) };
    else if (get(KEY_SENDER))
      config = { ...presetOf("taqnyat"), sender: get(KEY_SENDER) };
  } catch {
    config = null;
  }
  return { config, token: get(KEY_TOKEN), hint: get(KEY_HINT) };
}

type Panel = { config: SmsConfig; token: string } | null;
let cache: { at: number; panel: Panel } | null = null;
const CACHE_MS = 60 * 1000;
export function forgetSmsAccount() {
  cache = null;
}
/** حساب اللوحة إن ضُبط كاملًا وفُك تشفيره، وإلا null (إعداد الخادم). لا يرمي. */
async function panelAccount(): Promise<Panel> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.panel;
  let panel: Panel = null;
  if (databaseConfigured()) {
    try {
      const s = await stored();
      if (s.config && s.token && safeSmsUrl(s.config.url))
        panel = {
          config: s.config,
          // «مفتاح الخادم»: الحساب نفسه بمفتاح الخادم الحالي، فيُغيَّر المرسل بلا معرفة المفتاح.
          token:
            s.token === SERVER_KEY
              ? (process.env.SMS_WEBHOOK_TOKEN ?? "")
              : decryptDocument(
                  Buffer.from(s.token, "base64"),
                  encryptionKey(),
                ).toString("utf8"),
        };
    } catch {
      panel = null;
    }
  }
  cache = { at: Date.now(), panel };
  return panel;
}

/** الجوال (+9665xxxxxxxx) بالصيغة التي يطلبها المزوّد. */
export function formatPhone(to: string, style: SmsConfig["phone"]) {
  const local = to.slice(4);
  return style === "plus"
    ? to
    : style === "local"
      ? `0${local}`
      : `966${local}`;
}

/** الطلب كما يُرسل للمزوّد. مستقل للاختبار. */
export function buildSmsRequest(
  c: SmsConfig,
  token: string,
  to: string,
  message: string,
) {
  const fields: Record<string, unknown> = { ...parseExtra(c.extra) };
  const phone = formatPhone(to, c.phone);
  fields[c.toField] = c.toArray ? [phone] : phone;
  fields[c.messageField] = message;
  if (c.senderField && c.sender) fields[c.senderField] = c.sender;
  if (c.userField && c.user) fields[c.userField] = c.user;
  const headers: Record<string, string> = { accept: "application/json" };
  if (c.auth === "bearer") headers.authorization = `Bearer ${token}`;
  if (c.auth === "header" && c.authName) headers[c.authName] = token;
  if (c.auth === "body" && c.authName) fields[c.authName] = token;
  let body: string;
  if (c.format === "form") {
    headers["content-type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(
      Object.entries(fields).map(([k, v]) => [
        k,
        Array.isArray(v) ? v.join(",") : String(v),
      ]),
    ).toString();
  } else {
    headers["content-type"] = "application/json";
    body = JSON.stringify(fields);
  }
  return { url: c.url, init: { method: "POST", headers, body } };
}

async function sendWith(
  panel: NonNullable<Panel>,
  to: string,
  message: string,
  transport: typeof fetch,
) {
  if (!/^\+9665\d{8}$/.test(to)) throw new Error("SMS rejected");
  const { url, init } = buildSmsRequest(panel.config, panel.token, to, message);
  const response = await transport(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("SMS rejected");
  const { successField, successValues } = panel.config;
  if (successField) {
    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const ok = successValues
      .split(",")
      .map((v) => v.trim())
      .includes(String(data[successField]));
    if (!ok) throw new Error("SMS rejected");
  }
}

/** الإرسال الفعلي: حساب اللوحة إن ضُبط، وإلا إعداد الخادم كما كان. */
/** اسم المزوّد كما يظهر في الإشعار وجدول الانقطاعات. */
const providerName = (panel: Panel) =>
  panel
    ? (SMS_PROVIDERS.find((p) => p.id === panel.config.provider)?.label ??
      panel.config.provider)
    : `إعداد الخادم (${process.env.SMS_PROVIDER || "webhook"})`;
const record = async (
  ok: boolean,
  by: "send" | "check",
  panel: Panel,
  reason = "",
) =>
  (await import("./sms-health")).recordSmsResult(
    ok,
    by,
    providerName(panel),
    reason,
  );

export async function sendSiteSms(
  to: string,
  message: string,
  transport: typeof fetch = fetch,
) {
  // جوال غير صالح خطأ في الطلب لا في الخدمة: لا يُرصد.
  if (!/^\+9665\d{8}$/.test(to)) throw new Error("SMS rejected");
  const panel = await panelAccount();
  try {
    if (panel) await sendWith(panel, to, message, transport);
    else await sendSms(to, message, process.env, transport);
  } catch (e) {
    await record(false, "send", panel, "فشل الإرسال");
    throw e;
  }
  await record(true, "send", panel);
}

/** طلب فحص الربط بلا إرسال رسالة، بالمفتاح وطريقته نفسها. */
export function buildHealthRequest(c: SmsConfig, token: string) {
  const headers: Record<string, string> = { accept: "application/json" };
  const fields: Record<string, string> = {};
  if (c.auth === "bearer") headers.authorization = `Bearer ${token}`;
  if (c.auth === "header" && c.authName) headers[c.authName] = token;
  if (c.auth === "body" && c.authName) fields[c.authName] = token;
  if (c.userField && c.user) fields[c.userField] = c.user;
  if (c.healthMethod === "GET") {
    const url = new URL(c.healthUrl);
    for (const [k, v] of Object.entries(fields)) url.searchParams.set(k, v);
    return { url: url.href, init: { method: "GET", headers } };
  }
  if (c.format === "form") {
    headers["content-type"] = "application/x-www-form-urlencoded";
    return {
      url: c.healthUrl,
      init: {
        method: "POST",
        headers,
        body: new URLSearchParams(fields).toString(),
      },
    };
  }
  headers["content-type"] = "application/json";
  return {
    url: c.healthUrl,
    init: { method: "POST", headers, body: JSON.stringify(fields) },
  };
}

/**
 * فحص الربط مع مقدّم الخدمة (دوريًا مع الصيانة، ومن زر «افحص الربط الآن»): يستعلم بلا رسالة ويسجّل
 * النتيجة. بلا رابط فحص (ولا إعداد خادم معروف) يُتخطّى ويبقى الرصد من الإرسال الفعلي.
 */
export async function checkSmsHealth(transport: typeof fetch = fetch) {
  forgetSmsAccount();
  const panel = await panelAccount();
  let config: SmsConfig | null = panel?.config ?? null;
  let token = panel?.token ?? "";
  if (!panel && process.env.SMS_PROVIDER === "taqnyat") {
    config = { ...presetOf("taqnyat") };
    token = process.env.SMS_WEBHOOK_TOKEN ?? "";
  }
  if (!config?.healthUrl || !safeSmsUrl(config.healthUrl))
    return { checked: false as const };
  let ok = false;
  let reason = "";
  try {
    const { url, init } = buildHealthRequest(config, token);
    const response = await transport(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    ok = response.ok;
    if (!ok) reason = `رد المزوّد ${response.status}`;
  } catch {
    reason = "لا رد من المزوّد";
  }
  await record(ok, "check", panel, reason);
  return { checked: true as const, ok, reason };
}

function owner(user: SessionUser) {
  if (user?.role !== "admin")
    throw new HttpError(403, "حساب الرسائل النصية للمدير العام فقط");
}

/** للوحة: الحالة والتجهيزات بلا أي سر. */
export async function smsAccountStatus(user: SessionUser) {
  owner(user);
  const s = await stored();
  return {
    source: s.config && s.token ? ("panel" as const) : ("server" as const),
    providers: SMS_PROVIDERS,
    config: s.config ?? {
      ...presetOf("taqnyat"),
      sender: process.env.SMS_SENDER ?? "",
    },
    tokenHint: s.token === SERVER_KEY ? "مفتاح الخادم" : s.hint,
    /** يمكن ترك المفتاح فارغًا لاستعمال مفتاح الخادم الحالي (تقنيات). */
    serverKey: serverKeyAvailable(),
  };
}

const field = z.string().trim().max(80);
const configSchema = z
  .object({
    provider: z.enum(SMS_PROVIDERS.map((p) => p.id) as [string, ...string[]]),
    url: z.string().trim().max(300),
    sender: z.string().trim().max(40),
    user: z.string().trim().max(80),
    auth: z.enum(["bearer", "header", "body", "none"]),
    authName: field,
    format: z.enum(["json", "form"]),
    toField: field.min(1),
    toArray: z.boolean(),
    messageField: field.min(1),
    senderField: field,
    userField: field,
    phone: z.enum(["intl", "plus", "local"]),
    successField: field,
    successValues: z.string().trim().max(120),
    extra: z.string().max(1000),
    healthUrl: z.string().trim().max(300),
    healthMethod: z.enum(["GET", "POST"]),
  })
  .strict();
const save = z
  .object({
    config: configSchema,
    /** فارغ: يبقى المفتاح المحفوظ. */
    token: z.string().trim().max(500).optional(),
  })
  .strict();

async function put(key: string, value: string, userId: string) {
  await db().query(
    `INSERT INTO jdatna.site_settings(key,value,updated_at,updated_by) VALUES($1,$2,now(),$3)
     ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now(),updated_by=EXCLUDED.updated_by`,
    [key, value, userId],
  );
}
const audit = (userId: string, details: object) =>
  db()
    .query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,details) VALUES(gen_random_uuid(),$1,'site.sms',$2)",
      [userId, JSON.stringify(details)],
    )
    .catch(() => {});

export async function saveSmsAccount(user: SessionUser, input: unknown) {
  owner(user);
  const { config, token } = save.parse(input);
  if (!safeSmsUrl(config.url))
    throw new HttpError(
      400,
      "رابط الواجهة يجب أن يبدأ بـ https ويكون نطاقًا عامًا لمزوّد الرسائل",
    );
  if (config.healthUrl && !safeSmsUrl(config.healthUrl))
    throw new HttpError(400, "رابط فحص الربط يجب أن يكون https بنطاق عام");
  if ((config.auth === "header" || config.auth === "body") && !config.authName)
    throw new HttpError(400, "اكتب اسم الحقل أو الترويسة التي تحمل المفتاح");
  const current = await stored();
  // بلا مفتاح ولا مفتاح محفوظ: مفتاح الخادم إن كان الخادم على تقنيات والحساب تقنيات.
  const useServerKey =
    config.auth !== "none" &&
    !token &&
    !current.token &&
    config.provider === "taqnyat" &&
    serverKeyAvailable();
  if (config.auth !== "none" && !token && !current.token && !useServerKey)
    throw new HttpError(400, "اكتب مفتاح الواجهة (API)");
  // مفتاح الخادم لتقنيات وحدها: الانتقال لمزوّد آخر يحتاج مفتاحه.
  if (current.token === SERVER_KEY && !token && config.provider !== "taqnyat")
    throw new HttpError(400, "اكتب مفتاح الواجهة (API) لهذا المزوّد");
  await put(KEY_CONFIG, JSON.stringify(config), user.id);
  await db().query("DELETE FROM jdatna.site_settings WHERE key=$1", [
    KEY_SENDER,
  ]);
  if (token) {
    if (token.length < 8) throw new HttpError(400, "مفتاح الواجهة قصير");
    await put(
      KEY_TOKEN,
      encryptDocument(Buffer.from(token, "utf8"), encryptionKey()).toString(
        "base64",
      ),
      user.id,
    );
    await put(KEY_HINT, token.slice(-4), user.id);
  } else if (useServerKey) {
    await put(KEY_TOKEN, SERVER_KEY, user.id);
    await put(KEY_HINT, "", user.id);
  } else if (config.auth === "none" && !current.token) {
    // مزوّد بلا مفتاح: علامة فارغة مشفّرة ليُعدّ الحساب مضبوطًا.
    await put(
      KEY_TOKEN,
      encryptDocument(Buffer.from("-", "utf8"), encryptionKey()).toString(
        "base64",
      ),
      user.id,
    );
  }
  // لا يُكتب المفتاح في السجل.
  await audit(user.id, {
    provider: config.provider,
    url: config.url,
    sender: config.sender,
    tokenChanged: Boolean(token),
  });
  forgetSmsAccount();
  return smsAccountStatus(user);
}

/** الرجوع إلى إعداد الخادم: يُحذف حساب اللوحة. */
export async function clearSmsAccount(user: SessionUser) {
  owner(user);
  await db().query("DELETE FROM jdatna.site_settings WHERE key=ANY($1)", [
    KEYS,
  ]);
  await audit(user.id, { cleared: true });
  forgetSmsAccount();
  return smsAccountStatus(user);
}

/** رسالة تجربة إلى جوال يكتبه المدير، بالإعداد الفعلي (اللوحة أو الخادم). */
export async function testSmsAccount(
  user: SessionUser,
  input: unknown,
  transport: typeof fetch = fetch,
) {
  owner(user);
  const { phone } = z
    .object({ phone: z.string().trim().max(20) })
    .strict()
    .parse(input);
  const digits = phone
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\D/g, "");
  const to = /^05\d{8}$/.test(digits)
    ? `+966${digits.slice(1)}`
    : /^9665\d{8}$/.test(digits)
      ? `+${digits}`
      : "";
  if (!to) throw new HttpError(400, "اكتب جوالًا سعوديًا مثل 05xxxxxxxx");
  forgetSmsAccount();
  try {
    await sendSiteSms(
      to,
      "رسالة تجربة من لوحة الإدارة: الرسائل النصية تعمل.",
      transport,
    );
  } catch {
    throw new HttpError(
      502,
      "لم تُرسل الرسالة. راجع رابط الواجهة والمفتاح واسم المرسل وأسماء الحقول",
    );
  }
  await audit(user.id, { test: true });
  return { sent: true };
}
