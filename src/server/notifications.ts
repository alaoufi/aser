import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { databaseConfigured, db } from "./db";

/**
 * جرس «الإشعارات» (قرار المالك 2026-11-27): كل إشعار يُرسل للعضو يُحفظ ليجده في الموقع والتطبيق
 * بعد أن يختفي من شريط الجوال. الوسم نفسه يستبدل غير المقروء السابق (كما يفعل الجوال).
 */
export async function saveNotification(
  userId: string,
  n: { title: string; body: string; url: string; tag?: string },
) {
  if (!databaseConfigured()) return;
  try {
    if (n.tag)
      await db().query(
        "DELETE FROM jdatna.notifications WHERE user_id=$1 AND tag=$2 AND read_at IS NULL",
        [userId, n.tag],
      );
    await db().query(
      "INSERT INTO jdatna.notifications(id,user_id,title,body,url,tag) VALUES($1,$2,$3,$4,$5,$6)",
      [
        randomUUID(),
        userId,
        n.title.slice(0, 200),
        (n.body ?? "").slice(0, 1000),
        safeUrl(n.url),
        n.tag ?? null,
      ],
    );
    // آخر ٥٠٠ فقط (كانت ٢٠٠؛ رُفعت مع «صندوق الإشعارات» للعضو، 9.18.4.6).
    await db().query(
      `DELETE FROM jdatna.notifications WHERE user_id=$1 AND id NOT IN
         (SELECT id FROM jdatna.notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 500)`,
      [userId],
    );
  } catch {
    // حفظ الإشعار لا يوقف الطلب أو الرسالة.
  }
}

/** روابط داخل الموقع فقط. */
function safeUrl(url: string) {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//")
    ? url.slice(0, 500)
    : "/";
}

type Item = {
  id: string;
  title: string;
  body: string;
  url: string;
  createdAt: string;
  read: boolean;
};
const COLUMNS = `id,title,body,url,created_at AS "createdAt",(read_at IS NOT NULL) AS read`;

/**
 * الجرس: كل غير المقروء (الأحدث فالأقدم) بالأعلى، ثم آخر ثلاثة مقروءة فقط؛ والباقي في «صندوق الإشعارات»
 * (طلبا المالك 2026-12-05 و2026-12-06). total عدد الكل لرابط الصندوق.
 */
/** وسم الإشعار التجريبي: يُحذف تلقائيًا بعد ساعة (طلب المالك 2026-12-09). */
export const TEST_TAG = "push-test";
/** يحذف إشعارات العضو التجريبية التي مضت عليها ساعة، قبل عرض الجرس والصندوق. */
async function dropExpiredTests(userId: string) {
  await db()
    .query(
      "DELETE FROM jdatna.notifications WHERE user_id=$1 AND tag=$2 AND created_at<now()-interval '1 hour'",
      [userId, TEST_TAG],
    )
    .catch(() => {});
}

export async function myNotifications(user: SessionUser) {
  await dropExpiredTests(user.id);
  const [items, counts] = await Promise.all([
    db().query(
      `(SELECT ${COLUMNS},created_at AS at FROM jdatna.notifications WHERE user_id=$1 AND read_at IS NULL AND handled_at IS NULL)
       UNION ALL
       (SELECT ${COLUMNS},created_at AS at FROM jdatna.notifications WHERE user_id=$1 AND read_at IS NOT NULL AND handled_at IS NULL
         ORDER BY created_at DESC LIMIT 3)
       ORDER BY read,at DESC`,
      [user.id],
    ),
    db().query(
      `SELECT count(*) FILTER (WHERE read_at IS NULL AND handled_at IS NULL)::int AS unread,count(*)::int AS total
         FROM jdatna.notifications WHERE user_id=$1`,
      [user.id],
    ),
  ]);
  return {
    items: items.rows.map(({ at: _at, ...n }) => n) as Item[],
    unread: counts.rows[0].unread as number,
    total: counts.rows[0].total as number,
  };
}

const boxQuery = z
  .object({ before: z.iso.datetime({ offset: true }).optional() })
  .strict();

/** «صندوق الإشعارات» للعضو: كل إشعاراته الأحدث فالأقدم، ٣٠ في الصفحة. */
export async function notificationsBox(user: SessionUser, input: unknown) {
  const { before } = boxQuery.parse(input);
  await dropExpiredTests(user.id);
  const rows = (
    await db().query(
      `SELECT ${COLUMNS} FROM jdatna.notifications
        WHERE user_id=$1 AND ($2::timestamptz IS NULL OR created_at<$2)
        ORDER BY created_at DESC,id DESC LIMIT 31`,
      [user.id, before ?? null],
    )
  ).rows as Item[];
  return { items: rows.slice(0, 30), more: rows.length > 30 };
}

const readSchema = z.union([
  z.object({ read: z.literal("all") }).strict(),
  z.object({ read: z.uuid() }).strict(),
]);
export async function readNotifications(user: SessionUser, input: unknown) {
  const v = readSchema.parse(input);
  await db().query(
    v.read === "all"
      ? "UPDATE jdatna.notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL"
      : "UPDATE jdatna.notifications SET read_at=now() WHERE user_id=$1 AND id=$2 AND read_at IS NULL",
    v.read === "all" ? [user.id] : [user.id, v.read],
  );
  return myNotifications(user);
}
