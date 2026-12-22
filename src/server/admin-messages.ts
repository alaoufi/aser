import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { db, transaction } from "./db";
import { HttpError } from "./security";
import { prepareProductImage } from "./media";
import { dropPrivate, getPrivate, putPrivate } from "./storage";

/**
 * مراسلة الأعضاء والأسر من الإدارة (طلب المالك 2026-12-18): رسالة بعنوان ونص، وصورة ورابط اختياريين،
 * لعضو أو أكثر أو للجميع، والفئة: الأعضاء أو الأسر المنتجة أو الاثنان. تصل إشعارًا في الجرس والجوال،
 * ويفتحها المستلم في صفحتها. لا تصل لحسابات مراجعة المتجر ولا للمحذوفة ولا لمرسلها.
 */
const AUDIENCES = ["members", "families", "both"] as const;
type Audience = (typeof AUDIENCES)[number];

function requireMessages(user: SessionUser) {
  if (!can(user, "messages"))
    throw new HttpError(403, "مراسلة الأعضاء والأسر لمن له صلاحيتها");
}

/** الأسرة: من له ملف أسرة معتمد. العضو: من ليس له ملف أسرة معتمد. */
function audienceSql(audience: Audience, alias = "u") {
  const family = `EXISTS(SELECT 1 FROM jdatna.producer_profiles pp WHERE pp.user_id=${alias}.id AND pp.status='approved')`;
  const base = `${alias}.deleted_at IS NULL AND NOT ${alias}.review_account`;
  return audience === "both"
    ? base
    : `${base} AND ${audience === "families" ? "" : "NOT "}${family}`;
}

const pickSchema = z
  .object({
    audience: z.enum(AUDIENCES),
    q: z.string().trim().max(60).default(""),
  })
  .strict();
/** البحث عن مستلمين بالاسم أو اسم الأسرة أو الجوال (حتى 30)، مع عدد الفئة كلها. */
export async function findRecipients(user: SessionUser, input: unknown) {
  requireMessages(user);
  const v = pickSchema.parse(input);
  const like = `%${v.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const [rows, total] = await Promise.all([
    db().query(
      // اسم الأسرة المعلن وحده (قرار المالك 2026-12-18)؛ البحث يجد المعلن والداخلي.
      `SELECT u.id,u.name,COALESCE(p.trade_name,p.name) AS family,
          CASE WHEN p.id IS NULL THEN 'member' ELSE 'family' END AS kind
         FROM jdatna.users u
         LEFT JOIN jdatna.producer_profiles p ON p.user_id=u.id AND p.status='approved'
        WHERE ${audienceSql(v.audience)} AND u.id<>$2
          AND ($1='%%' OR u.name ILIKE $1 OR p.name ILIKE $1 OR p.trade_name ILIKE $1 OR u.phone LIKE $1)
        ORDER BY u.created_at DESC LIMIT 30`,
      [like, user.id],
    ),
    db().query(
      `SELECT count(*)::int AS n FROM jdatna.users u WHERE ${audienceSql(v.audience)} AND u.id<>$1`,
      [user.id],
    ),
  ]);
  return {
    items: rows.rows as {
      id: string;
      name: string;
      family: string | null;
      kind: "member" | "family";
    }[],
    total: total.rows[0].n as number,
  };
}

const sendSchema = z
  .object({
    title: z.string().trim().min(1, "اكتب عنوان الرسالة").max(120),
    body: z.string().trim().min(1, "اكتب نص الرسالة").max(2000),
    link: z
      .string()
      .trim()
      .max(500)
      .refine((s) => !s || /^https:\/\/[^\s]+$/.test(s), {
        message: "الرابط يبدأ بـ https://",
      })
      .default(""),
    audience: z.enum(AUDIENCES),
    target: z.enum(["all", "selected"]),
    ids: z.array(z.uuid()).max(500).default([]),
  })
  .strict();

/** يرسل الرسالة: تُحفظ مع مستلميها، ثم يُشعَر كل مستلم (دون أن ينتظر المرسل اكتمال الإشعارات). */
export async function sendAdminMessage(
  user: SessionUser,
  input: unknown,
  image: File | null,
) {
  requireMessages(user);
  const v = sendSchema.parse(input);
  if (v.target === "selected" && !v.ids.length)
    throw new HttpError(400, "اختر مستلمًا واحدًا على الأقل");
  const id = randomUUID();
  let key: string | null = null;
  if (image) {
    key = "private/admin-messages/" + id;
    await putPrivate(key, await prepareProductImage(image));
  }
  let recipients: string[];
  try {
    recipients = await transaction(async (client) => {
      const users = (
        await client.query(
          `SELECT u.id FROM jdatna.users u WHERE ${audienceSql(v.audience)} AND u.id<>$1
             AND ($2::boolean OR u.id=ANY($3::uuid[]))`,
          [user.id, v.target === "all", v.ids],
        )
      ).rows.map((r) => r.id as string);
      if (!users.length)
        throw new HttpError(400, "لا يوجد مستلم مطابق لاختيارك");
      await client.query(
        `INSERT INTO jdatna.admin_messages(id,title,body,image_key,link_url,audience,target,sent_by)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          id,
          v.title,
          v.body,
          key,
          v.link || null,
          v.audience,
          v.target,
          user.id,
        ],
      );
      await client.query(
        `INSERT INTO jdatna.admin_message_recipients(message_id,user_id) SELECT $1,unnest($2::uuid[])`,
        [id, users],
      );
      await client.query(
        "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES($1,$2,'message.send',$3,$4)",
        [
          randomUUID(),
          user.id,
          id,
          JSON.stringify({
            title: v.title,
            audience: v.audience,
            target: v.target,
            recipients: users.length,
          }),
        ],
      );
      return users;
    });
  } catch (error) {
    await dropPrivate(key);
    throw error;
  }
  void notifyRecipients(id, v.title, v.body, recipients);
  return { id, recipients: recipients.length };
}

/** إشعار المستلمين خمسة خمسة؛ فشل أحدهم لا يوقف البقية. */
async function notifyRecipients(
  id: string,
  title: string,
  body: string,
  users: string[],
) {
  const { notifyUser, pushDeviceCounts } = await import("./push");
  const payload = {
    title,
    body: body.length > 140 ? `${body.slice(0, 140)}…` : body,
    url: `/notifications/m/${id}`,
    tag: `admin-message-${id}`,
    // تبقى عند خدمة الإشعارات أربعة أسابيع، فتصل الجهاز المغلق متى اتصل، وتبقى ظاهرة في المتصفح.
    ttl: 28 * 24 * 3600,
    sticky: true,
  };
  for (let i = 0; i < users.length; i += 5)
    await Promise.all(
      users.slice(i, i + 5).map(async (u) => {
        // كم جهازًا مفعّلًا للمستلم، وكم منها قبلت خدمة الإشعارات إرساله: تقرير الوصول في الإدارة.
        const devices = await pushDeviceCounts(u)
          .then((c) => c.web + c.iphone)
          .catch(() => 0);
        const sent = await notifyUser(u, payload).catch(() => 0);
        await db()
          .query(
            "UPDATE jdatna.admin_message_recipients SET push_devices=$3,push_sent=$4 WHERE message_id=$1 AND user_id=$2",
            [id, u, devices, sent],
          )
          .catch(() => {});
      }),
    );
}

/** الرسائل المرسلة للإدارة، الأحدث فالأقدم، بعدد المستلمين ومن قرأ. */
export async function adminMessages(user: SessionUser) {
  requireMessages(user);
  return (
    await db().query(
      `SELECT m.id,m.title,m.body,m.link_url AS link,(m.image_key IS NOT NULL) AS image,m.audience,m.target,
          m.created_at AS "createdAt",
          (SELECT count(*)::int FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id) AS recipients,
          (SELECT count(*)::int FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id AND r.read_at IS NOT NULL) AS reads,
          (SELECT count(*)::int FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id AND r.push_sent>0) AS pushed,
          (SELECT count(*)::int FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id AND r.push_devices=0) AS "noDevice",
          (SELECT count(*)::int FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id AND r.push_devices>0 AND r.push_sent=0) AS failed
         FROM jdatna.admin_messages m
        ORDER BY m.created_at DESC LIMIT 100`,
    )
  ).rows;
}

/** هل يرى العضو الرسالة؟ مستلمها، أو من له صلاحية المراسلة. */
async function visibleMessage(user: SessionUser, id: string) {
  const uuid = z.uuid().safeParse(id);
  if (!uuid.success) throw new HttpError(404, "الرسالة غير موجودة");
  const row = (
    await db().query(
      `SELECT m.id,m.title,m.body,m.link_url AS link,m.image_key,m.created_at AS "createdAt",
          EXISTS(SELECT 1 FROM jdatna.admin_message_recipients r WHERE r.message_id=m.id AND r.user_id=$2) AS mine
         FROM jdatna.admin_messages m WHERE m.id=$1`,
      [uuid.data, user.id],
    )
  ).rows[0] as
    | {
        id: string;
        title: string;
        body: string;
        link: string | null;
        image_key: string | null;
        createdAt: string;
        mine: boolean;
      }
    | undefined;
  if (!row || !(row.mine || can(user, "messages")))
    throw new HttpError(404, "الرسالة غير موجودة");
  return row;
}

/** صفحة الرسالة للمستلم: تُعلَّم مقروءة. */
export async function readAdminMessage(user: SessionUser, id: string) {
  const { image_key, mine, ...m } = await visibleMessage(user, id);
  if (mine)
    await db().query(
      "UPDATE jdatna.admin_message_recipients SET read_at=now() WHERE message_id=$1 AND user_id=$2 AND read_at IS NULL",
      [m.id, user.id],
    );
  return {
    ...m,
    image: image_key ? `/api/notifications/messages/${m.id}/image` : null,
  };
}

export async function adminMessageImage(user: SessionUser, id: string) {
  const m = await visibleMessage(user, id);
  const data = m.image_key ? await getPrivate(m.image_key) : null;
  if (!data) throw new HttpError(404, "الصورة غير موجودة");
  return data;
}

/**
 * أحدث رسالة إدارة لم يقرأها العضو (حتى 30 يومًا)، لتظهر نافذةً في الموقع لمن لم تصله على جهازه:
 * المتصفح بلا إذن إشعارات، أو إشعار فاته (طلب المالك 2026-12-18: «اهتم بنشره على المتصفحات بشكل قوي»).
 */
export async function unreadAdminMessage(user: SessionUser) {
  const row = (
    await db().query(
      `SELECT m.id,m.title,m.body,(m.image_key IS NOT NULL) AS image
         FROM jdatna.admin_message_recipients r JOIN jdatna.admin_messages m ON m.id=r.message_id
        WHERE r.user_id=$1 AND r.read_at IS NULL AND m.created_at>now()-interval '30 days'
        ORDER BY m.created_at DESC LIMIT 1`,
      [user.id],
    )
  ).rows[0] as
    { id: string; title: string; body: string; image: boolean } | undefined;
  if (!row) return { message: null };
  return {
    message: {
      id: row.id,
      title: row.title,
      body: row.body.length > 220 ? `${row.body.slice(0, 220)}…` : row.body,
      image: row.image ? `/api/notifications/messages/${row.id}/image` : null,
    },
  };
}
