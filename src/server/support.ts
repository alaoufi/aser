import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { db, transaction } from "./db";
import { HttpError } from "./security";
import { rateLimit } from "./auth";
import { msg } from "./messages";

/**
 * «رسائل المستخدمين» (المرحلة 2 من قائمة المالك 2026-11-22، بدأت 2026-12-02؛ المرجع «أي خدمة» AYK-046):
 * العضو يكتب للإدارة في موضوع (دعم، شكوى، اقتراح، للإدارة)، والإدارة ترد في المحادثة نفسها.
 * - الحالة: مفتوحة (تنتظر الإدارة)، تم الرد (تنتظر العضو)، مغلقة. رد العضو على المغلقة يفتحها.
 * - غير المقروء: رسائل الطرف الآخر بعد آخر قراءة. الإدارة لها قراءة واحدة مشتركة.
 * - إشعار للإدارة (المدير العام وصاحب صلاحية «support») عند كل رسالة من عضو، وللعضو عند كل رد.
 * - «الاقتراحات» العامة (بلا حساب) باقية كما هي.
 */
export const SUPPORT_TOPICS = [
  "support",
  "complaint",
  "suggestion",
  "admin",
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];
export const SUPPORT_STATUSES = ["open", "answered", "closed"] as const;

const body = z
  .string()
  .trim()
  .min(2, "اكتب رسالتك")
  .max(3000, "الرسالة أطول من 3000 حرف");

function guardAdmin(user: SessionUser) {
  if (!can(user, "support"))
    throw new HttpError(403, "رسائل المستخدمين لمن أُعطي قسمها في الإدارة");
}

async function notifyManagers(
  title: string,
  text: string,
  ticketId: string,
  partyId: string,
) {
  try {
    const { notifyUser } = await import("./push");
    const { recordAdminAlert } = await import("./admin-inbox");
    await recordAdminAlert("support", {
      title,
      body: text.length > 300 ? `${text.slice(0, 300)}…` : text,
      url: `/admin/support?t=${ticketId}`,
      tag: `support-${ticketId}`,
      partyId,
    });
    const managers = (
      await db().query(
        `SELECT id FROM jdatna.users WHERE (role='admin' OR 'support'=ANY(permissions))
           AND suspended_at IS NULL AND deleted_at IS NULL`,
      )
    ).rows as { id: string }[];
    await Promise.all(
      managers.map((m) =>
        notifyUser(m.id, {
          title,
          body: text.length > 120 ? `${text.slice(0, 120)}…` : text,
          url: `/admin/support?t=${ticketId}`,
          tag: `support-${ticketId}`,
        }).catch(() => 0),
      ),
    );
  } catch {}
}

const TICKET_COLUMNS = `t.id,t.topic,t.subject,t.status,t.created_at AS "createdAt",t.updated_at AS "updatedAt"`;

/** موضوعات العضو، الأحدث أولًا، مع عدد ردود الإدارة غير المقروءة. */
export async function myTickets(user: SessionUser) {
  return (
    await db().query(
      `SELECT ${TICKET_COLUMNS},
         (SELECT count(*)::int FROM jdatna.support_messages m
           WHERE m.ticket_id=t.id AND m.from_admin AND m.created_at>t.user_read_at) AS unread
         FROM jdatna.support_tickets t WHERE t.user_id=$1 ORDER BY t.updated_at DESC LIMIT 100`,
      [user.id],
    )
  ).rows;
}

/** عدد ردود الإدارة غير المقروءة للعضو (لشارة القائمة). */
export async function myUnreadSupport(user: SessionUser) {
  return Number(
    (
      await db().query(
        `SELECT count(*)::int AS n FROM jdatna.support_messages m
           JOIN jdatna.support_tickets t ON t.id=m.ticket_id
          WHERE t.user_id=$1 AND m.from_admin AND m.created_at>t.user_read_at`,
        [user.id],
      )
    ).rows[0]?.n ?? 0,
  );
}

const createSchema = z
  .object({
    topic: z.enum(SUPPORT_TOPICS),
    subject: z.string().trim().min(3, "اكتب عنوانًا قصيرًا").max(120),
    body,
  })
  .strict();

export async function createTicket(user: SessionUser, input: unknown) {
  const v = createSchema.parse(input);
  await rateLimit("support-new:" + user.id, 5, 3600);
  const id = randomUUID();
  await transaction(async (client) => {
    await client.query(
      "INSERT INTO jdatna.support_tickets(id,user_id,topic,subject) VALUES($1,$2,$3,$4)",
      [id, user.id, v.topic, v.subject],
    );
    await client.query(
      "INSERT INTO jdatna.support_messages(id,ticket_id,from_admin,sender_id,body) VALUES($1,$2,false,$3,$4)",
      [randomUUID(), id, user.id, v.body],
    );
  });
  await notifyManagers(
    await msg("support.alert.newTitle", { name: user.name }),
    `${v.subject}: ${v.body}`,
    id,
    user.id,
  );
  return ticketForMember(user, id);
}

async function thread(id: string) {
  const ticket = (
    await db().query(
      `SELECT ${TICKET_COLUMNS},t.user_id AS "userId",u.name AS "userName",u.phone AS "userPhone",
              t.user_read_at AS "userReadAt",t.admin_read_at AS "adminReadAt"
         FROM jdatna.support_tickets t JOIN jdatna.users u ON u.id=t.user_id WHERE t.id=$1`,
      [id],
    )
  ).rows[0];
  if (!ticket) return null;
  ticket.messages = (
    await db().query(
      `SELECT m.id,m.from_admin AS "fromAdmin",m.body,m.created_at AS "createdAt"
         FROM jdatna.support_messages m WHERE m.ticket_id=$1 ORDER BY m.created_at,m.id`,
      [id],
    )
  ).rows;
  return ticket;
}

/** محادثة العضو (موضوعه فقط)، وتُعلَّم ردود الإدارة مقروءة. لا يرى العضو من رد باسمه. */
export async function ticketForMember(user: SessionUser, id: string) {
  z.uuid().parse(id);
  const t = await thread(id);
  if (!t || t.userId !== user.id)
    throw new HttpError(404, "الرسالة غير موجودة");
  await db().query(
    "UPDATE jdatna.support_tickets SET user_read_at=now() WHERE id=$1",
    [id],
  );
  const { userPhone: _p, adminReadAt: _a, ...rest } = t;
  return rest;
}

export async function replyAsMember(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  z.uuid().parse(id);
  const text = z.object({ body }).strict().parse(input).body;
  await rateLimit("support-reply:" + user.id, 30, 3600);
  const t = (
    await db().query(
      "SELECT subject FROM jdatna.support_tickets WHERE id=$1 AND user_id=$2",
      [id, user.id],
    )
  ).rows[0];
  if (!t) throw new HttpError(404, "الرسالة غير موجودة");
  await db().query(
    "INSERT INTO jdatna.support_messages(id,ticket_id,from_admin,sender_id,body) VALUES($1,$2,false,$3,$4)",
    [randomUUID(), id, user.id, text],
  );
  // رد العضو يعيدها مفتوحة تنتظر الإدارة (ولو كانت مغلقة).
  await db().query(
    "UPDATE jdatna.support_tickets SET status='open',updated_at=now(),user_read_at=now() WHERE id=$1",
    [id],
  );
  await notifyManagers(
    await msg("support.alert.replyTitle", { name: user.name }),
    `${t.subject}: ${text}`,
    id,
    user.id,
  );
  return ticketForMember(user, id);
}

const listSchema = z
  .object({
    status: z.enum(["all", ...SUPPORT_STATUSES]).optional(),
    topic: z.enum(["all", ...SUPPORT_TOPICS]).optional(),
    q: z.string().trim().max(80).optional(),
  })
  .strict();

/** للإدارة: الموضوعات بحسب الحالة والنوع والبحث، مع غير المقروء وعدد كل حالة. */
export async function adminTickets(user: SessionUser, input: unknown) {
  guardAdmin(user);
  const { status = "open", topic = "all", q = "" } = listSchema.parse(input);
  const rows = (
    await db().query(
      `SELECT ${TICKET_COLUMNS},u.name AS "userName",u.phone AS "userPhone",
         (SELECT count(*)::int FROM jdatna.support_messages m WHERE m.ticket_id=t.id AND NOT m.from_admin
            AND (t.admin_read_at IS NULL OR m.created_at>t.admin_read_at)) AS unread,
         (SELECT m.body FROM jdatna.support_messages m WHERE m.ticket_id=t.id ORDER BY m.created_at DESC LIMIT 1) AS "lastBody"
         FROM jdatna.support_tickets t JOIN jdatna.users u ON u.id=t.user_id
        WHERE ($1='all' OR t.status=$1) AND ($2='all' OR t.topic=$2)
          AND ($3='' OR t.subject ILIKE '%'||$3||'%' OR u.name ILIKE '%'||$3||'%' OR u.phone LIKE '%'||$3||'%')
        ORDER BY (t.status='open') DESC,t.updated_at DESC LIMIT 200`,
      [status, topic, q],
    )
  ).rows;
  const counts = Object.fromEntries(
    (
      await db().query(
        "SELECT status,count(*)::int AS n FROM jdatna.support_tickets GROUP BY status",
      )
    ).rows.map((r: { status: string; n: number }) => [r.status, r.n]),
  );
  return { rows, counts };
}

/** للإدارة: المحادثة كاملة باسم العضو وجواله، وتُعلَّم مقروءة. */
export async function adminTicket(user: SessionUser, id: string) {
  guardAdmin(user);
  z.uuid().parse(id);
  const t = await thread(id);
  if (!t) throw new HttpError(404, "الرسالة غير موجودة");
  await db().query(
    "UPDATE jdatna.support_tickets SET admin_read_at=now() WHERE id=$1",
    [id],
  );
  return t;
}

const adminAct = z
  .object({
    body: body.optional(),
    status: z.enum(SUPPORT_STATUSES).optional(),
  })
  .strict()
  .refine((v) => v.body || v.status, "اكتب ردًا أو اختر حالة");

/** رد الإدارة (يجعلها «تم الرد» ويُشعر العضو)، أو تغيير الحالة (إغلاق أو فتح). */
export async function adminAnswer(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  guardAdmin(user);
  z.uuid().parse(id);
  const v = adminAct.parse(input);
  const t = (
    await db().query(
      'SELECT user_id AS "userId",subject FROM jdatna.support_tickets WHERE id=$1',
      [id],
    )
  ).rows[0] as { userId: string; subject: string } | undefined;
  if (!t) throw new HttpError(404, "الرسالة غير موجودة");
  if (v.body) {
    await db().query(
      "INSERT INTO jdatna.support_messages(id,ticket_id,from_admin,sender_id,body) VALUES($1,$2,true,$3,$4)",
      [randomUUID(), id, user.id, v.body],
    );
  }
  const status = v.status ?? (v.body ? "answered" : undefined);
  await db().query(
    "UPDATE jdatna.support_tickets SET status=COALESCE($2,status),updated_at=now(),admin_read_at=now() WHERE id=$1",
    [id, status ?? null],
  );
  await db()
    .query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES(gen_random_uuid(),$1,'support.answer',$2,$3)",
      [user.id, id, JSON.stringify({ replied: Boolean(v.body), status })],
    )
    .catch(() => {});
  if (v.body || status === "closed") {
    const { handleAdminAlert } = await import("./admin-inbox");
    await handleAdminAlert(
      `support-${id}`,
      user,
      v.body ? "ردّ على الرسالة" : "أغلق الرسالة",
    );
  }
  if (v.body) {
    // الرد «صادرة» في «صندوق الإشعارات»: من أرسله ولمن (طلب المالك 2026-12-06).
    const { recordAdminSent } = await import("./admin-inbox");
    await recordAdminSent("support", user, t.userId, {
      title: `ردّ على: ${t.subject}`,
      body: v.body,
      url: `/admin/support?t=${id}`,
    });
    try {
      const { notifyUser } = await import("./push");
      await notifyUser(t.userId, {
        title: await msg("support.alert.answerTitle"),
        body: `${t.subject}: ${v.body.length > 100 ? `${v.body.slice(0, 100)}…` : v.body}`,
        url: `/support/messages?t=${id}`,
        tag: `support-${id}`,
      });
    } catch {}
  }
  return adminTicket(user, id);
}

/** عدد الموضوعات المفتوحة غير المقروءة للإدارة (لشارة القائمة). */
export async function adminSupportPending(user: SessionUser) {
  guardAdmin(user);
  return Number(
    (
      await db().query(
        `SELECT count(*)::int AS n FROM jdatna.support_tickets t
          WHERE t.status='open' AND EXISTS(SELECT 1 FROM jdatna.support_messages m WHERE m.ticket_id=t.id
            AND NOT m.from_admin AND (t.admin_read_at IS NULL OR m.created_at>t.admin_read_at))`,
      )
    ).rows[0]?.n ?? 0,
  );
}
