import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { isManager } from "../lib/permissions";
import { databaseConfigured, db } from "./db";
import { HttpError } from "./security";

/**
 * «صندوق الإشعارات» في لوحة الإدارة (طلب المالك 2026-12-05): كل إشعار يُرسل لأعضاء الإدارة يُحفظ هنا مرة واحدة
 * مشتركًا بينهم، فيُراجع لاحقًا بمصدره ونصه وتاريخه، ومن اطّلع عليه، ومن عالجه (ردّ أو قرار) ومتى.
 * غير المعالَج يبقى بالأعلى ومميّزًا حتى يُعالَج. إشعار الجوال الشخصي لكل عضو يبقى كما هو.
 */
export const INBOX_SOURCES = [
  "approvals",
  "support",
  "moderation",
  "security",
  "sms",
  "suggestions",
  "reports",
  "producers",
  "recipes",
] as const;
export type InboxSource = (typeof INBOX_SOURCES)[number];

/** من يرى المصدر: صلاحية القسم، أو null للمدير الكامل وحده، أو '*' لكل أعضاء الإدارة. */
const SOURCE_PERM: Record<InboxSource, string | null> = {
  approvals: "approvals",
  support: "support",
  moderation: "moderation",
  security: null,
  sms: "*",
  suggestions: null,
  reports: "reports",
  producers: "producers",
  recipes: "recipes",
};

const safeUrl = (url: string) =>
  url.startsWith("/") && !url.startsWith("//") ? url.slice(0, 500) : "/admin";

/** يُسجَّل الإشعار الإداري. الوسم نفسه قبل معالجته يحدّث الصف ويزيد العدد بدل التكرار. لا يُفشل العملية. */
export async function recordAdminAlert(
  source: InboxSource,
  n: {
    title: string;
    body?: string;
    url: string;
    tag?: string;
    /** العضو أو الأسرة المرسِل، إن كان الإشعار رسالة منه للإدارة. */
    partyId?: string | null;
  },
) {
  if (!databaseConfigured()) return;
  try {
    const url = safeUrl(n.url);
    const title = n.title.slice(0, 200);
    const body = (n.body ?? "").slice(0, 1000);
    if (n.tag) {
      const updated = (
        await db().query(
          `UPDATE jdatna.admin_inbox SET title=$2,body=$3,url=$4,updated_at=now(),repeats=repeats+1,
             seen_at=NULL,seen_by=NULL,archived_at=NULL,archived_by=NULL
           WHERE tag=$1 AND handled_at IS NULL`,
          [n.tag, title, body, url],
        )
      ).rowCount;
      if (updated) return;
    }
    await db().query(
      "INSERT INTO jdatna.admin_inbox(id,source,perm,title,body,url,tag,party_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        randomUUID(),
        source,
        SOURCE_PERM[source],
        title,
        body,
        url,
        n.tag ?? null,
        n.partyId ?? null,
      ],
    );
  } catch {
    // سجل الصندوق لا يوقف الإشعار ولا العملية.
  }
}

/** إشعار من عضو إدارة لعضو أو أسرة: يُرسل كالمعتاد، ويُحفظ «صادرة» في الصندوق برابط مكانه في الإدارة. */
export async function notifyFromAdmin(
  actor: SessionUser,
  source: InboxSource,
  adminUrl: string,
  userId: string,
  payload: { title: string; body: string; url: string; tag?: string },
) {
  await recordAdminSent(source, actor, userId, {
    title: payload.title,
    body: payload.body,
    url: adminUrl,
  });
  const { notifyUser } = await import("./push");
  return notifyUser(userId, payload);
}

/**
 * رسالة «صادرة» من عضو إدارة لعضو أو أسرة (رد، قرار، تنبيه): تُحفظ في الصندوق معالَجة بمرسلها،
 * للمرجعية، ولا تُحسب في «بانتظار المعالجة». url رابط مكانها في لوحة الإدارة. لا يُفشل العملية.
 */
export async function recordAdminSent(
  source: InboxSource,
  actor: SessionUser,
  partyId: string,
  n: { title: string; body?: string; url: string },
) {
  if (!databaseConfigured()) return;
  try {
    await db().query(
      `INSERT INTO jdatna.admin_inbox(id,source,perm,direction,title,body,url,actor_id,party_id,
         seen_at,seen_by,handled_at,handled_by,handled_note)
       VALUES($1,$2,$3,'out',$4,$5,$6,$7,$8,now(),$7,now(),$7,'أُرسل')`,
      [
        randomUUID(),
        source,
        SOURCE_PERM[source],
        n.title.slice(0, 200),
        (n.body ?? "").slice(0, 1000),
        safeUrl(n.url),
        actor.id,
        partyId,
      ],
    );
  } catch {}
}

/**
 * عولج الإشعار من مكانه (ردّ على رسالة مستخدم، قرار في رسالة مشبوهة، اعتماد أسرة أو مندوب…): يُعلَّم بمن عالجه
 * ومتى، وينتقل من جرس كل أعضاء الإدارة إلى صندوقهم فيقل العدّاد (قرار المالك 2026-12-07). لا يُفشل العملية.
 */
export async function handleAdminAlert(
  tag: string,
  user: SessionUser,
  note: string,
) {
  if (!databaseConfigured()) return;
  try {
    await db().query(
      `UPDATE jdatna.admin_inbox SET handled_at=now(),handled_by=$2,handled_note=$3,
         seen_at=COALESCE(seen_at,now()),seen_by=COALESCE(seen_by,$2)
       WHERE tag=$1 AND handled_at IS NULL`,
      [tag, user.id, note.slice(0, 300)],
    );
    // أجراس أعضاء الإدارة فقط: إشعار العضو أو الأسرة بالوسم نفسه يبقى له. والمدير المخصص (عضو أُعطي
    // أقسامًا) من الإدارة أيضًا؛ كان إشعاره يبقى غير مقروء بعد معالجته فيبدو جديدًا (2026-12-09).
    await db().query(
      `UPDATE jdatna.notifications n SET handled_at=now(),read_at=COALESCE(n.read_at,now())
         FROM jdatna.users u
        WHERE n.tag=$1 AND n.handled_at IS NULL AND u.id=n.user_id
          AND (u.role IN ('admin','staff') OR cardinality(u.permissions)>0)`,
      [tag],
    );
  } catch {}
}

function guard(user: SessionUser) {
  if (!isManager(user)) throw new HttpError(403, "لا تملك صلاحية الوصول");
}
/** شرط الرؤية: المدير الكامل يرى الكل، والمشرف يرى «*» وما يملك صلاحيته. */
const VISIBLE = `($1::boolean OR i.perm='*' OR i.perm=ANY($2::text[]))`;
const visibleParams = (user: SessionUser) => [
  user.role === "admin",
  user.permissions ?? [],
];

export async function inboxCount(user: SessionUser) {
  guard(user);
  return {
    open: (
      await db().query(
        `SELECT count(*)::int AS n FROM jdatna.admin_inbox i WHERE i.handled_at IS NULL AND i.archived_at IS NULL AND ${VISIBLE}`,
        visibleParams(user),
      )
    ).rows[0].n as number,
  };
}

const listQuery = z
  .object({
    status: z.enum(["open", "handled", "archived", "all"]).default("all"),
    source: z.enum([...INBOX_SOURCES, "all"]).default("all"),
    direction: z.enum(["in", "out", "all"]).default("all"),
    before: z.iso.datetime({ offset: true }).optional(),
    // آخر صف في الصفحة السابقة: غير معالَج أم معالَج (الترتيب بالاثنين، فالمؤشر بهما).
    beforeOpen: z.enum(["true", "false"]).optional(),
  })
  .strict();

export type InboxRow = {
  id: string;
  source: InboxSource;
  title: string;
  body: string;
  url: string;
  repeats: number;
  createdAt: string;
  updatedAt: string;
  seenAt: string | null;
  seenBy: string | null;
  handledAt: string | null;
  handledBy: string | null;
  handledNote: string;
  archivedAt: string | null;
  archivedBy: string | null;
  direction: "in" | "out";
  actorName: string | null;
  partyName: string | null;
};

/**
 * القائمة: غير المعالَج أولًا (الأحدث فالأقدم)، ثم المعالَج بالأحدث. 50 في الصفحة. «الأقدم» بمؤشر آخر صف
 * (before + beforeOpen): كان بالتاريخ وحده، فإذا زاد غير المعالَج على 50 لم يظهر المعالَج الأحدث منه (9.18.4.7).
 */
export async function adminInbox(user: SessionUser, input: unknown) {
  guard(user);
  const { status, source, direction, before, beforeOpen } =
    listQuery.parse(input);
  const rows = (
    await db().query<InboxRow>(
      `SELECT i.id,i.source,i.title,i.body,i.url,i.repeats,i.created_at AS "createdAt",i.updated_at AS "updatedAt",
         i.seen_at AS "seenAt",sb.name AS "seenBy",i.handled_at AS "handledAt",hb.name AS "handledBy",
         i.handled_note AS "handledNote",i.archived_at AS "archivedAt",ab.name AS "archivedBy",
         i.direction,ac.name AS "actorName",pa.name AS "partyName"
       FROM jdatna.admin_inbox i
       LEFT JOIN jdatna.users sb ON sb.id=i.seen_by
       LEFT JOIN jdatna.users hb ON hb.id=i.handled_by
       LEFT JOIN jdatna.users ab ON ab.id=i.archived_by
       LEFT JOIN jdatna.users ac ON ac.id=i.actor_id
       LEFT JOIN jdatna.users pa ON pa.id=i.party_id
       WHERE ${VISIBLE}
         AND ($3='archived')=(i.archived_at IS NOT NULL)
         AND ($3::text IN ('all','archived') OR ($3='open')=(i.handled_at IS NULL))
         AND ($4::text='all' OR i.source=$4)
         AND ($5::timestamptz IS NULL OR CASE WHEN $7::boolean
               THEN (i.handled_at IS NULL AND i.updated_at<$5) OR i.handled_at IS NOT NULL
               ELSE i.handled_at IS NOT NULL AND i.updated_at<$5 END)
         AND ($6::text='all' OR i.direction=$6)
       ORDER BY (i.handled_at IS NULL) DESC,i.updated_at DESC LIMIT 51`,
      [
        ...visibleParams(user),
        status,
        source,
        before ?? null,
        direction,
        beforeOpen !== "false",
      ],
    )
  ).rows;
  return {
    rows: rows.slice(0, 50),
    more: rows.length > 50,
    ...(await inboxCount(user)),
  };
}

const actInput = z
  .object({
    action: z.enum(["seen", "handled", "reopen", "archive", "unarchive"]),
    note: z.string().trim().max(300).default(""),
  })
  .strict();

/**
 * «أرشفة»: يختفي من القائمة والعدد ويبقى في «المؤرشفة» (ويرجع إن تكرر). «إلغاء الأرشفة»: يرجع للقائمة.
 * «فتح»: يُسجَّل أول من اطّلع. «تمت المعالجة»: من عالجه ومتى (مع ملاحظة اختيارية). «إعادة فتح»: يرجع بالأعلى.
 * من لا يرى الإشعار لا يغيّره.
 */
export async function actOnInbox(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  guard(user);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, "الإشعار غير موجود");
  const { action, note } = actInput.parse(input);
  const set =
    action === "seen"
      ? "seen_at=COALESCE(seen_at,now()),seen_by=COALESCE(seen_by,$3)"
      : action === "handled"
        ? `handled_at=now(),handled_by=$3,handled_note=$4,
           seen_at=COALESCE(seen_at,now()),seen_by=COALESCE(seen_by,$3)`
        : action === "archive"
          ? `archived_at=now(),archived_by=$3,
             seen_at=COALESCE(seen_at,now()),seen_by=COALESCE(seen_by,$3)`
          : action === "unarchive"
            ? "archived_at=NULL,archived_by=NULL"
            : "handled_at=NULL,handled_by=NULL,handled_note='',archived_at=NULL,archived_by=NULL";
  // ما لا يستعمل العضو في التحديث لا يمرّره (المعامل غير المستعمل لا يُعرف نوعه).
  const params: unknown[] = [
    ...visibleParams(user),
    ...(action === "reopen" || action === "unarchive" ? [] : [user.id]),
  ];
  if (action === "handled") params.push(note);
  const found = (
    await db().query(
      `UPDATE jdatna.admin_inbox i SET ${set} WHERE i.id=$${params.length + 1} AND ${VISIBLE} RETURNING i.id`,
      [...params, id],
    )
  ).rowCount;
  if (!found) throw new HttpError(404, "الإشعار غير موجود");
  if (action !== "seen")
    await db().query(
      "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES(gen_random_uuid(),$1,$2,$3,$4)",
      [user.id, `inbox.${action}`, id, JSON.stringify({ note })],
    );
  return { ok: true };
}
