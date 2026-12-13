import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { db } from "./db";
import { HttpError } from "./security";
import { msg } from "./messages";
import { sendMessage } from "./chat";

/**
 * تأكيد الاستلام والتقييم بعد اتفاق الطلب (قرار المالك 2026-11-29):
 * - بعد «موافقة وإتمام» الطلب في المحادثة، يُسأل العميل والأسرة في كل دخول: «هل تم إنجاز الطلب؟».
 * - «تم» يفتح «قيّم طلبك» مباشرة. العميل يقيّم الأسرة والمنتج، والأسرة تقيّم العميل.
 * - «لم يتم» يؤجل السؤال إلى اليوم التالي، ويُبلَّغ الطرف الآخر برسالة في المحادثة (مرة كل 6 ساعات على الأكثر).
 * - تحديث 2026-11-30 (المالك): زر واضح «تأكيد الاستلام والتقييم» في بطاقة الطلب بالمحادثة، وتذكير
 *   يومي بإشعار حتى يؤكد ويقيّم، مدة 14 يومًا من الاتفاق.
 * - مرحلتان متتاليتان (المالك 2026-11-30): (1) الاتفاق: العميل يرسل الطلب، والأسرة تؤكد الموافقة.
 *   (2) الاستلام والتقييم: العميل وحده يؤكد الاستلام ثم يقيّم الأسرة، وبعد تأكيده تقيّم الأسرة العميل.
 *   الأسرة لا تُسأل عن التسليم.
 */
/** القيمة الافتراضية؛ الفعلية من «الإعدادات» (receipt.windowDays). */
export const RECEIPT_WINDOW_DAYS = 14;
const NOTIFY_EVERY_HOURS = 6;
/** مدة السؤال، والتأجيل بعد «لم يتم»، والتذكير وساعاته: من «الإعدادات» (2026-12-01). */
const receiptSettings = async () => {
  const v = await (await import("./admin-settings")).settingValues();
  return {
    days: v["receipt.windowDays"],
    snooze: v["receipt.snoozeHours"],
    reminders: v["receipt.reminders"],
    from: v["receipt.remindFrom"],
    to: v["receipt.remindTo"],
  };
};

export type PendingReceipt = {
  orderId: string;
  /** طلب من صفحة المنتج (9.18.8.2): بلا محادثة. */
  conversationId: string | null;
  productName: string;
  /** الطرف الآخر: اسم الأسرة للعميل، واسم العميل للأسرة. */
  otherName: string;
  side: "customer" | "family";
  /** null: لم يُجب بعد بـ«تم». وإن أُجيب، فالمتبقي هو التقييم. */
  confirmedAt: string | null;
  /** أجاب «لم يتم» قريبًا: لا يظهر السؤال المنبثق حتى اليوم التالي (والزر في المحادثة يبقى). */
  snoozed: boolean;
  /** للأسرة: العميل لم يؤكد الاستلام بعد، فلا تقييم ولا سؤال حتى يؤكد. */
  waiting: boolean;
  /** ما يُقيَّم بعد «تم»: [النوع، الهدف]. فارغ إن قيّم كل شيء. */
  rate: { kind: "family" | "product" | "member"; target: string }[];
};

/** طلبات اتُّفق عليها خلال 3 أيام ولم يكتمل لهذا المستخدم تأكيدها أو تقييمها. */
export async function pendingReceipts(
  user: SessionUser,
): Promise<PendingReceipt[]> {
  const cfg = await receiptSettings();
  const rows = (
    await db().query(
      `SELECT o.id AS "orderId",co.conversation_id AS "conversationId",o.snapshot->>'productName' AS "productName",
              CASE WHEN o.user_id=$1 THEN 'customer' ELSE 'family' END AS side,
              CASE WHEN o.user_id=$1 THEN COALESCE(p.trade_name,p.name) ELSE COALESCE(NULLIF(o.customer_name,''),u.name) END AS "otherName",
              r.confirmed_at AS "confirmedAt",cr.confirmed_at AS "customerConfirmedAt",
              (r.not_yet_at > now() - ($3 || ' hours')::interval) AS snoozed,o.producer_id AS "producerId",o.product_id AS "productId",o.user_id AS "customerId",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='family') AS "ratedFamily",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='product') AS "ratedProduct",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='member') AS "ratedMember"
         FROM jdatna.order_requests o
         LEFT JOIN jdatna.chat_orders co ON co.order_id=o.id
         JOIN jdatna.producer_profiles p ON p.id=o.producer_id
         JOIN jdatna.users u ON u.id=o.user_id
         LEFT JOIN jdatna.order_receipts r ON r.order_id=o.id AND r.user_id=$1
         LEFT JOIN jdatna.order_receipts cr ON cr.order_id=o.id AND cr.user_id=o.user_id
        WHERE o.status='completed' AND co.cancel_requested_at IS NULL AND o.request_hash<>'store-review'
          AND COALESCE(co.completed_at,o.updated_at) > now() - ($2 || ' days')::interval
          AND (o.user_id=$1 OR p.user_id=$1) AND o.user_id<>p.user_id
        ORDER BY COALESCE(co.completed_at,o.updated_at) DESC LIMIT 20`,
      [user.id, String(cfg.days), String(cfg.snooze)],
    )
  ).rows;
  const out: PendingReceipt[] = [];
  for (const r of rows) {
    const rate: PendingReceipt["rate"] =
      r.side === "customer"
        ? [
            ...(r.ratedFamily
              ? []
              : [{ kind: "family" as const, target: r.producerId }]),
            ...(r.ratedProduct || !r.productId
              ? []
              : [{ kind: "product" as const, target: r.productId }]),
          ]
        : r.ratedMember
          ? []
          : [{ kind: "member" as const, target: r.customerId }];
    // الأسرة تبدأ من التقييم بعد تأكيد العميل للاستلام، ولا تُسأل عن التسليم.
    const confirmed =
      r.side === "customer" ? r.confirmedAt : r.customerConfirmedAt;
    const waiting = r.side === "family" && !confirmed;
    // أكّد ولم يبقَ ما يقيّمه: انتهى.
    if (confirmed && !rate.length) continue;
    out.push({
      orderId: r.orderId,
      conversationId: r.conversationId,
      productName: r.productName,
      otherName: r.otherName,
      side: r.side,
      confirmedAt: confirmed ? new Date(confirmed).toISOString() : null,
      snoozed: r.side === "customer" && !confirmed && Boolean(r.snoozed),
      waiting,
      rate,
    });
  }
  return out;
}

const answer = z.object({ orderId: z.uuid(), done: z.boolean() }).strict();

export async function answerReceipt(user: SessionUser, input: unknown) {
  const v = answer.parse(input);
  const item = (await pendingReceipts(user)).find(
    (p) => p.orderId === v.orderId,
  );
  // تأكيد الاستلام للعميل وحده.
  if (!item || item.side !== "customer")
    throw new HttpError(404, "لا يوجد طلب ينتظر تأكيدك");
  if (v.done) {
    await db().query(
      `INSERT INTO jdatna.order_receipts(order_id,user_id,confirmed_at) VALUES($1,$2,now())
       ON CONFLICT (order_id,user_id) DO UPDATE SET confirmed_at=COALESCE(jdatna.order_receipts.confirmed_at,now())`,
      [v.orderId, user.id],
    );
    // «تم الاستلام» يفتح التقييم للطرفين، وتُبلَّغ الأسرة فورًا لتقيّم العميل (المالك 2026-12-13).
    await notifyFamilyReceipt(user, item).catch(() => {});
    return { ...item, confirmedAt: new Date().toISOString() };
  }
  // «لم يتم»: يبقى السؤال، ويُبلَّغ الطرف الآخر برسالة (لا أكثر من مرة كل 6 ساعات).
  // now() وقت بداية هذه العملية: يساوي not_yet_at فقط إن حدّثناه الآن، أي إن حان وقت الإبلاغ.
  const notify = (
    await db().query(
      `INSERT INTO jdatna.order_receipts(order_id,user_id,not_yet_count,not_yet_at) VALUES($1,$2,1,now())
       ON CONFLICT (order_id,user_id) DO UPDATE SET not_yet_count=jdatna.order_receipts.not_yet_count+1,
         not_yet_at=CASE WHEN jdatna.order_receipts.not_yet_at IS NULL OR jdatna.order_receipts.not_yet_at < now() - ($3 || ' hours')::interval
                         THEN now() ELSE jdatna.order_receipts.not_yet_at END
       RETURNING not_yet_at = now() AS notify`,
      [v.orderId, user.id, String(NOTIFY_EVERY_HOURS)],
    )
  ).rows[0]?.notify;
  if (notify && item.conversationId)
    await sendMessage(user, item.conversationId, {
      body: await msg("receipt.msg.customerNotYet", {
        product: item.productName,
      }),
    });
  return { ...item, snoozed: true };
}

/**
 * التذكير اليومي (قرار المالك 2026-11-30): كل طرف لم يؤكد الاستلام أو لم يقيّم يصله إشعار مرة في
 * اليوم، بين 9 صباحًا و9 مساءً بتوقيت الرياض، مدة 14 يومًا من الاتفاق. أول تذكير بعد يوم من الاتفاق،
 * و«لم يتم» يؤجله يومًا. يفتح الإشعار المحادثة على السؤال. يعمل مع الصيانة الدورية (scripts/cleanup-auth.ts).
 */
export async function remindReceipts(limit = 200, at = new Date()) {
  // الرياض UTC+3 بلا توقيت صيفي: لا إشعارات ليلًا.
  const cfg = await receiptSettings();
  const hour = (at.getUTCHours() + 3) % 24;
  if (!cfg.reminders || hour < cfg.from || hour >= cfg.to) return 0;
  const day = (h: number) => `${h} hours`;
  const due = (
    await db().query(
      `SELECT o.id AS "orderId",co.conversation_id AS "conversationId",o.snapshot->>'productName' AS product,
              x.uid AS "userId",x.side,r.confirmed_at AS "confirmedAt",
              CASE WHEN x.side='customer' THEN COALESCE(p.trade_name,p.name) ELSE COALESCE(NULLIF(o.customer_name,''),u.name) END AS other
         FROM jdatna.order_requests o
         LEFT JOIN jdatna.chat_orders co ON co.order_id=o.id
         JOIN jdatna.producer_profiles p ON p.id=o.producer_id
         JOIN jdatna.users u ON u.id=o.user_id
         CROSS JOIN LATERAL (VALUES (o.user_id,'customer'),(p.user_id,'family')) AS x(uid,side)
         LEFT JOIN jdatna.order_receipts r ON r.order_id=o.id AND r.user_id=x.uid
         LEFT JOIN jdatna.order_receipts cr ON cr.order_id=o.id AND cr.user_id=o.user_id
        WHERE o.status='completed' AND co.cancel_requested_at IS NULL AND o.user_id<>p.user_id AND o.request_hash<>'store-review'
          AND (x.side='customer' OR cr.confirmed_at IS NOT NULL)
          AND COALESCE(co.completed_at,o.updated_at) > now() - ($2 || ' days')::interval
          AND GREATEST(COALESCE(co.completed_at,o.updated_at),COALESCE(cr.confirmed_at,'-infinity'),COALESCE(r.reminded_at,'-infinity'),COALESCE(r.not_yet_at,'-infinity'))
              < now() - $3::interval
          AND NOT (cr.confirmed_at IS NOT NULL AND EXISTS (
                SELECT 1 FROM jdatna.ratings g WHERE g.order_id=o.id AND g.rater_id=x.uid))
        ORDER BY COALESCE(co.completed_at,o.updated_at) LIMIT $1`,
      [limit, String(cfg.days), day(cfg.snooze)],
    )
  ).rows as {
    orderId: string;
    conversationId: string | null;
    product: string;
    userId: string;
    side: "customer" | "family";
    confirmedAt: string | null;
    other: string;
  }[];
  const { notifyUser } = await import("./push");
  for (const d of due) {
    await db().query(
      `INSERT INTO jdatna.order_receipts(order_id,user_id,reminded_at) VALUES($1,$2,now())
       ON CONFLICT (order_id,user_id) DO UPDATE SET reminded_at=now()`,
      [d.orderId, d.userId],
    );
    // العميل: الاستلام ثم التقييم. الأسرة: تقييم العميل بعد تأكيده.
    const key =
      d.side === "family" ? "family" : d.confirmedAt ? "rate" : "customer";
    const vars = { product: d.product, other: d.other };
    await notifyUser(d.userId, {
      title: await msg(`receipt.remind.${key}Title`, vars),
      body: await msg(`receipt.remind.${key}Body`, vars),
      url: d.conversationId
        ? `/messages?c=${d.conversationId}&receipt=${d.orderId}`
        : `/orders?receipt=${d.orderId}`,
      tag: `receipt-${d.orderId}`,
    }).catch(() => {});
  }
  return due.length;
}

/** إبلاغ الأسرة بتأكيد العميل للاستلام، ودعوتها لتقييمه. */
async function notifyFamilyReceipt(user: SessionUser, item: PendingReceipt) {
  const family = (
    await db().query(
      "SELECT p.user_id AS uid FROM jdatna.order_requests o JOIN jdatna.producer_profiles p ON p.id=o.producer_id WHERE o.id=$1",
      [item.orderId],
    )
  ).rows[0]?.uid as string | undefined;
  if (!family) return;
  const vars = { product: item.productName, other: user.name || "العميل" };
  const { notifyUser } = await import("./push");
  await notifyUser(family, {
    title: await msg("receipt.confirmed.title", vars),
    body: await msg("receipt.confirmed.body", vars),
    url: item.conversationId
      ? `/messages?c=${item.conversationId}&receipt=${item.orderId}`
      : `/orders?receipt=${item.orderId}`,
    tag: `receipt-${item.orderId}`,
  });
  if (item.conversationId)
    await sendMessage(user, item.conversationId, {
      body: await msg("receipt.msg.customerConfirmed", vars),
    });
}
