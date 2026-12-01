import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { db, databaseConfigured } from "./db";
import { decryptDocument, encryptDocument, HttpError } from "./security";
import { sendSms } from "./sms";

/**
 * حساب الرسائل النصية الخاص بالموقع في «الإعدادات» (قرار المالك 2026-12-01): الشركة نفسها (تقنيات)،
 * وحساب ومفتاح واجهة (API) لكل موقع، يُعدَّلان من اللوحة بلا تدخل برمجي.
 * - المفتاح يُحفظ مشفّرًا (AES-256-GCM بمفتاح DOCUMENT_ENCRYPTION_KEY)، ولا يُرجع أبدًا؛ تظهر آخر 4 أحرف فقط.
 * - إن لم يُضبط الحساب في اللوحة يبقى إعداد الخادم (/etc/jdatna) كما هو، فلا يتوقف شيء.
 * - للمدير العام وحده.
 */
const TAQNYAT_URL = "https://api.taqnyat.sa/v1/messages";
const KEY_SENDER = "sms.sender";
const KEY_TOKEN = "sms.token";
const KEY_HINT = "sms.tokenHint";

const encryptionKey = () => {
  const hex = process.env.DOCUMENT_ENCRYPTION_KEY ?? "";
  if (!/^[a-f0-9]{64}$/i.test(hex))
    throw new HttpError(503, "مفتاح التشفير غير مضبوط على الخادم");
  return Buffer.from(hex, "hex");
};

let cache: { at: number; env: Record<string, string | undefined> } | null =
  null;
const CACHE_MS = 60 * 1000;

async function stored() {
  const rows = (
    await db().query(
      "SELECT key,value FROM jdatna.site_settings WHERE key=ANY($1)",
      [[KEY_SENDER, KEY_TOKEN, KEY_HINT]],
    )
  ).rows as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  return {
    sender: get(KEY_SENDER),
    token: get(KEY_TOKEN),
    hint: get(KEY_HINT),
  };
}

/** إعداد الإرسال: حساب اللوحة إن ضُبط كاملًا، وإلا إعداد الخادم. لا يرمي أبدًا. */
export async function smsEnv(): Promise<Record<string, string | undefined>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.env;
  let env: Record<string, string | undefined> = process.env;
  if (databaseConfigured()) {
    try {
      const s = await stored();
      if (s.sender && s.token) {
        const token = decryptDocument(
          Buffer.from(s.token, "base64"),
          encryptionKey(),
        ).toString("utf8");
        env = {
          ...process.env,
          SMS_PROVIDER: "taqnyat",
          SMS_WEBHOOK_URL: TAQNYAT_URL,
          SMS_WEBHOOK_TOKEN: token,
          SMS_SENDER: s.sender,
        };
      }
    } catch {
      // تعذّر القراءة أو فك التشفير: إعداد الخادم.
    }
  }
  cache = { at: Date.now(), env };
  return env;
}
export function forgetSmsAccount() {
  cache = null;
}

function owner(user: SessionUser) {
  if (user?.role !== "admin")
    throw new HttpError(403, "حساب الرسائل النصية للمدير العام فقط");
}

/** للوحة: الحالة بلا أي سر. */
export async function smsAccountStatus(user: SessionUser) {
  owner(user);
  const s = await stored();
  return {
    source: s.sender && s.token ? ("panel" as const) : ("server" as const),
    provider: "تقنيات (Taqnyat)",
    sender: s.sender,
    tokenHint: s.hint,
    serverSender: process.env.SMS_SENDER ?? "",
  };
}

const save = z
  .object({
    sender: z.string().trim().min(2).max(11),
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
  const v = save.parse(input);
  if (!/^[A-Za-z0-9 .-]+$/.test(v.sender))
    throw new HttpError(
      400,
      "اسم المرسل حروف إنجليزية وأرقام كما اعتمدته تقنيات",
    );
  const current = await stored();
  if (!v.token && !current.token)
    throw new HttpError(400, "اكتب مفتاح الواجهة (API)");
  await put(KEY_SENDER, v.sender, user.id);
  if (v.token) {
    if (v.token.length < 16) throw new HttpError(400, "مفتاح الواجهة قصير");
    await put(
      KEY_TOKEN,
      encryptDocument(Buffer.from(v.token, "utf8"), encryptionKey()).toString(
        "base64",
      ),
      user.id,
    );
    await put(KEY_HINT, v.token.slice(-4), user.id);
  }
  // لا يُكتب المفتاح في السجل.
  await audit(user.id, { sender: v.sender, tokenChanged: Boolean(v.token) });
  forgetSmsAccount();
  return smsAccountStatus(user);
}

/** الرجوع إلى إعداد الخادم: يُحذف حساب اللوحة. */
export async function clearSmsAccount(user: SessionUser) {
  owner(user);
  await db().query("DELETE FROM jdatna.site_settings WHERE key=ANY($1)", [
    [KEY_SENDER, KEY_TOKEN, KEY_HINT],
  ]);
  await audit(user.id, { cleared: true });
  forgetSmsAccount();
  return smsAccountStatus(user);
}

/** رسالة تجربة إلى جوال يكتبه المدير، بالإعداد الفعلي (اللوحة أو الخادم). */
export async function testSmsAccount(user: SessionUser, input: unknown) {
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
    await sendSms(
      to,
      "رسالة تجربة من لوحة الإدارة: الرسائل النصية تعمل.",
      await smsEnv(),
    );
  } catch {
    throw new HttpError(
      502,
      "لم تُرسل الرسالة. تأكد من المفتاح واسم المرسل في حساب تقنيات",
    );
  }
  await audit(user.id, { test: true });
  return { sent: true };
}
