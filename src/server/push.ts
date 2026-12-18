import { SITE_URL } from "@/lib/seo";
import webpush from "web-push";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { databaseConfigured, db } from "./db";
import { notifyApns } from "./apns";

/** محتوى إشعار الجوال: يظهر خارج الموقع ويفتح الرابط عند الضغط. */
export type PushPayload = {
  title: string;
  body: string;
  url: string;
  /** يستبدل الإشعار السابق بنفس الوسم بدل تكديسه. */
  tag?: string;
  /** مدة بقاء الإشعار عند خدمة الإشعارات حتى يتصل الجهاز (ثوانٍ)؛ الافتراضي يوم. */
  ttl?: number;
  /** يبقى ظاهرًا في المتصفح حتى يتفاعل معه صاحبه (رسائل الإدارة). */
  sticky?: boolean;
};
type Subscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};
type Transport = (sub: Subscription, payload: string) => Promise<unknown>;

let keys: { publicKey: string; privateKey: string } | null = null;
/** مفاتيح VAPID: تُولَّد مرة على الخادم وتُحفظ في القاعدة، لا في الكود ولا في الإعدادات. */
async function vapid() {
  if (keys) return keys;
  const read = async () =>
    (
      await db().query(
        `SELECT public_key AS "publicKey",private_key AS "privateKey" FROM jdatna.push_config WHERE id=1`,
      )
    ).rows[0] as typeof keys;
  keys = await read();
  if (!keys) {
    const fresh = webpush.generateVAPIDKeys();
    await db().query(
      "INSERT INTO jdatna.push_config(id,public_key,private_key) VALUES(1,$1,$2) ON CONFLICT(id) DO NOTHING",
      [fresh.publicKey, fresh.privateKey],
    );
    keys = await read();
  }
  return keys!;
}

/** المفتاح العام فقط، ليشترك به المتصفح. */
export async function pushPublicKey() {
  return (await vapid()).publicKey;
}

/**
 * خدمات الإشعارات الرسمية للمتصفحات فقط: الخادم يرسل إلى هذا الرابط، فلا يُقبل عنوان آخر
 * (داخلي أو موقع غريب) يُستغل لإرسال طلبات من الخادم (SSRF، مراجعة 2026-11-24).
 * `.invalid` لا يُحلّ أبدًا (RFC 2606)، وتستعمله الاختبارات.
 */
const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
];
export function pushEndpointAllowed(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port || url.username) return false;
  const host = url.hostname.toLowerCase();
  return (
    PUSH_HOSTS.includes(host) ||
    host.endsWith(".push.apple.com") ||
    host.endsWith(".notify.windows.com") ||
    host.endsWith(".invalid")
  );
}

const subscriptionSchema = z
  .object({
    endpoint: z
      .url()
      .max(1000)
      .refine(pushEndpointAllowed, "رابط الاشتراك غير صالح"),
    expirationTime: z.number().nullable().optional(),
    keys: z
      .object({
        p256dh: z.string().min(20).max(200),
        auth: z.string().min(10).max(100),
      })
      .strict(),
  })
  .strict();

/** يربط جهاز المستخدم بإشعارات حسابه (جهاز واحد لحساب واحد). */
export async function subscribePush(user: SessionUser, input: unknown) {
  const s = subscriptionSchema.parse(input);
  await db().query(
    `INSERT INTO jdatna.push_subscriptions(endpoint,user_id,p256dh,auth) VALUES($1,$2,$3,$4)
     ON CONFLICT(endpoint) DO UPDATE SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth`,
    [s.endpoint, user.id, s.keys.p256dh, s.keys.auth],
  );
  return { subscribed: true };
}

export async function unsubscribePush(user: SessionUser, input: unknown) {
  const { endpoint } = z
    .object({ endpoint: z.string().max(1000) })
    .parse(input);
  await db().query(
    "DELETE FROM jdatna.push_subscriptions WHERE endpoint=$1 AND user_id=$2",
    [endpoint, user.id],
  );
  return { subscribed: false };
}

let transport: Transport | null = null;
/** للاختبارات فقط: بديل عن الإرسال الحقيقي. */
export function setPushTransport(t: Transport | null) {
  transport = t;
}

/**
 * يرسل إشعارًا لكل أجهزة المستخدم. لا يرمي أبدًا: فشل الإشعار لا يوقف الطلب أو الرسالة،
 * والاشتراك المنتهي (404/410) يُحذف.
 */
export async function notifyUser(userId: string, payload: PushPayload) {
  // يُحفظ أولًا ليظهر في جرس «الإشعارات» ولو لم يصل للجوال (قرار المالك 2026-11-27).
  const { saveNotification } = await import("./notifications");
  await saveNotification(userId, payload);
  // الويب وأندرويد (Web Push) والآيفون (Apple) معًا: الإشعار نفسه لكل أجهزة الحساب.
  const [web, iphone] = await Promise.all([
    notifyWeb(userId, payload),
    notifyApns(userId, payload),
  ]);
  return web + iphone;
}
/** عدد أجهزة الحساب المسجلة: المتصفح وأندرويد (Web Push)، والآيفون (Apple). */
export async function pushDeviceCounts(userId: string) {
  if (!databaseConfigured()) return { web: 0, iphone: 0 };
  const r = (
    await db().query(
      `SELECT (SELECT count(*)::int FROM jdatna.push_subscriptions WHERE user_id=$1) AS web,
              (SELECT count(*)::int FROM jdatna.apns_devices WHERE user_id=$1) AS iphone`,
      [userId],
    )
  ).rows[0] as { web: number; iphone: number };
  return r;
}

export type DeviceReport = {
  kind: "web" | "iphone";
  /** آخر 16 حرفًا من رابط الاشتراك: تعرف به الصفحة جهازها الحالي، دون كشف الرابط كاملًا. */
  tail: string;
  /** الخدمة التي تحمل الإشعار: fcm.googleapis.com لأندرويد وChrome، وغيرها للمتصفحات الأخرى. */
  service: string;
  createdAt: string;
  lastAttemptAt: string | null;
  lastStatus: number | null;
  lastError: string | null;
};
/** أجهزة الحساب ونتيجة آخر إرسال لكل منها، دون رابط الاشتراك نفسه. */
export async function pushDeviceReport(userId: string) {
  if (!databaseConfigured()) return [] as DeviceReport[];
  const web = (
    await db().query(
      `SELECT endpoint,created_at AS "createdAt",last_attempt_at AS "lastAttemptAt",
         last_status AS "lastStatus",last_error AS "lastError"
       FROM jdatna.push_subscriptions WHERE user_id=$1 ORDER BY created_at DESC`,
      [userId],
    )
  ).rows.map(({ endpoint, ...r }) => ({
    kind: "web" as const,
    tail: String(endpoint).slice(-16),
    service: (() => {
      try {
        return new URL(endpoint).hostname;
      } catch {
        return "";
      }
    })(),
    ...r,
  }));
  const iphone = (
    await db().query(
      `SELECT created_at AS "createdAt",last_attempt_at AS "lastAttemptAt",
         last_status AS "lastStatus",last_error AS "lastError"
       FROM jdatna.apns_devices WHERE user_id=$1 ORDER BY created_at DESC`,
      [userId],
    )
  ).rows.map((r) => ({
    kind: "iphone" as const,
    tail: "",
    service: "api.push.apple.com",
    ...r,
  }));
  return [...web, ...iphone] as DeviceReport[];
}

/**
 * إشعار تجريبي (طلب المالك 2026-12-09: «يهمني اكثر من حمل التطبيقات يصله رسالة او اشعار حتى لو كان
 * التطبيق مغلق»): يصل بعد ثوانٍ كأي إشعار حقيقي، فيغلق العضو التطبيق ويتأكد أنه يصل.
 * ويُحفظ في الجرس ويُبلَّغ الموقع المفتوح، فيظهر الرقم والنغمة (طلب المالك: «لا يظهر رقم ولا صوت»).
 */
export async function sendTestPush(
  userId: string,
  payload: PushPayload,
  delayMs = 10_000,
) {
  const devices = await pushDeviceCounts(userId);
  setTimeout(() => {
    void (async () => {
      await notifyUser(userId, payload).catch(() => 0);
      const { publishLive } = await import("./live");
      await publishLive([userId], { type: "message", c: "" }).catch(() => {});
    })();
  }, delayMs);
  return devices;
}
async function notifyWeb(userId: string, payload: PushPayload) {
  try {
    if (!databaseConfigured()) return 0;
    const subs = (
      (
        await db().query(
          "SELECT endpoint,p256dh,auth FROM jdatna.push_subscriptions WHERE user_id=$1",
          [userId],
        )
      ).rows as { endpoint: string; p256dh: string; auth: string }[]
    ).filter((s) => pushEndpointAllowed(s.endpoint));
    if (!subs.length) return 0;
    const v = await vapid();
    const { ttl, ...shown } = payload;
    const body = JSON.stringify(shown);
    const send: Transport =
      transport ??
      ((sub, data) =>
        webpush.sendNotification(sub, data, {
          TTL: ttl ?? 60 * 60 * 24,
          urgency: "high",
          vapidDetails: {
            subject: SITE_URL,
            publicKey: v.publicKey,
            privateKey: v.privateKey,
          },
        }));
    let sent = 0;
    await Promise.all(
      subs.map(async (s) => {
        try {
          await send(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            body,
          );
          sent++;
          await db().query(
            "UPDATE jdatna.push_subscriptions SET last_used_at=now(),last_attempt_at=now(),last_status=201,last_error=NULL WHERE endpoint=$1",
            [s.endpoint],
          );
        } catch (e) {
          const err = e as {
            statusCode?: number;
            body?: string;
            message?: string;
          };
          const status = err.statusCode;
          if (status === 404 || status === 410)
            await db().query(
              "DELETE FROM jdatna.push_subscriptions WHERE endpoint=$1",
              [s.endpoint],
            );
          // سبب الرفض كما ردّت الخدمة، ليظهر في «إشعارات هذا الجهاز» (2026-12-09).
          else
            await db()
              .query(
                "UPDATE jdatna.push_subscriptions SET last_attempt_at=now(),last_status=$2,last_error=$3 WHERE endpoint=$1",
                [
                  s.endpoint,
                  status ?? 0,
                  String(err.body || err.message || "خطأ في الاتصال").slice(
                    0,
                    300,
                  ),
                ],
              )
              .catch(() => {});
        }
      }),
    );
    return sent;
  } catch {
    return 0;
  }
}
