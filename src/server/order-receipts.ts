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
 * - «لم يتم» يُبقي السؤال للدخول التالي، ويُبلَّغ الطرف الآخر برسالة في المحادثة (مرة كل 6 ساعات على الأكثر).
 * - السؤال والتقييم متاحان 3 أيام من الاتفاق. والتقييم نفسه يبدأ من الاتفاق (الطلب «completed»).
 */
export const RECEIPT_WINDOW_DAYS = 3;
const NOTIFY_EVERY_HOURS = 6;

export type PendingReceipt = {
  orderId: string;
  conversationId: string;
  productName: string;
  /** الطرف الآخر: اسم الأسرة للعميل، واسم العميل للأسرة. */
  otherName: string;
  side: "customer" | "family";
  /** null: لم يُجب بعد بـ«تم». وإن أُجيب، فالمتبقي هو التقييم. */
  confirmedAt: string | null;
  /** ما يُقيَّم بعد «تم»: [النوع، الهدف]. فارغ إن قيّم كل شيء. */
  rate: { kind: "family" | "product" | "member"; target: string }[];
};

/** طلبات اتُّفق عليها خلال 3 أيام ولم يكتمل لهذا المستخدم تأكيدها أو تقييمها. */
export async function pendingReceipts(
  user: SessionUser,
): Promise<PendingReceipt[]> {
  const rows = (
    await db().query(
      `SELECT o.id AS "orderId",co.conversation_id AS "conversationId",o.snapshot->>'productName' AS "productName",
              CASE WHEN o.user_id=$1 THEN 'customer' ELSE 'family' END AS side,
              CASE WHEN o.user_id=$1 THEN COALESCE(p.trade_name,p.name) ELSE COALESCE(NULLIF(o.customer_name,''),u.name) END AS "otherName",
              r.confirmed_at AS "confirmedAt",o.producer_id AS "producerId",o.product_id AS "productId",o.user_id AS "customerId",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='family') AS "ratedFamily",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='product') AS "ratedProduct",
              EXISTS (SELECT 1 FROM jdatna.ratings x WHERE x.order_id=o.id AND x.rater_id=$1 AND x.kind='member') AS "ratedMember"
         FROM jdatna.chat_orders co
         JOIN jdatna.order_requests o ON o.id=co.order_id
         JOIN jdatna.producer_profiles p ON p.id=o.producer_id
         JOIN jdatna.users u ON u.id=o.user_id
         LEFT JOIN jdatna.order_receipts r ON r.order_id=o.id AND r.user_id=$1
        WHERE o.status='completed' AND co.completed_at > now() - ($2 || ' days')::interval
          AND (o.user_id=$1 OR p.user_id=$1) AND o.user_id<>p.user_id
        ORDER BY co.completed_at DESC LIMIT 10`,
      [user.id, String(RECEIPT_WINDOW_DAYS)],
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
    // أكّد ولم يبقَ ما يقيّمه: انتهى.
    if (r.confirmedAt && !rate.length) continue;
    out.push({
      orderId: r.orderId,
      conversationId: r.conversationId,
      productName: r.productName,
      otherName: r.otherName,
      side: r.side,
      confirmedAt: r.confirmedAt ? new Date(r.confirmedAt).toISOString() : null,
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
  if (!item) throw new HttpError(404, "لا يوجد طلب ينتظر تأكيدك");
  if (v.done) {
    await db().query(
      `INSERT INTO jdatna.order_receipts(order_id,user_id,confirmed_at) VALUES($1,$2,now())
       ON CONFLICT (order_id,user_id) DO UPDATE SET confirmed_at=COALESCE(jdatna.order_receipts.confirmed_at,now())`,
      [v.orderId, user.id],
    );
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
  if (notify)
    await sendMessage(user, item.conversationId, {
      body: await msg(
        item.side === "customer"
          ? "receipt.msg.customerNotYet"
          : "receipt.msg.familyNotYet",
        { product: item.productName },
      ),
    });
  return item;
}
