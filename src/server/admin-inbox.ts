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
};

/** يُسجَّل الإشعار الإداري. الوسم نفسه قبل معالجته يحدّث الصف ويزيد العدد بدل التكرار. لا يُفشل العملية. */
export async function recordAdminAlert(
  source: InboxSource,
  n: { title: string; body?: string; url: string; tag?: string },
) {
  if (!databaseConfigured()) return;
  try {
    const url =
      n.url.startsWith("/") && !n.url.startsWith("//")
        ? n.url.slice(0, 500)
        : "/admin";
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
      "INSERT INTO jdatna.admin_inbox(id,source,perm,title,body,url,tag) VALUES($1,$2,$3,$4,$5,$6,$7)",
      [
        randomUUID(),
        source,
        SOURCE_PERM[source],
        title,
        body,
        url,
        n.tag ?? null,
      ],
    );
  } catch {
    // سجل الصندوق لا يوقف الإشعار ولا العملية.
  }
}

/**
 * عولج الإشعار من مكانه (ردّ على رسالة مستخدم، قرار في رسالة مشبوهة…): يُعلَّم بمن عالجه ومتى.
 * لا يُفشل العملية.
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
    before: z.iso.datetime({ offset: true }).optional(),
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
};

/** القائمة: غير المعالَج أولًا (الأحدث فالأقدم)، ثم المعالَج بالأحدث. 50 في الصفحة. */
export async function adminInbox(user: SessionUser, input: unknown) {
  guard(user);
  const { status, source, before } = listQuery.parse(input);
  const rows = (
    await db().query<InboxRow>(
      `SELECT i.id,i.source,i.title,i.body,i.url,i.repeats,i.created_at AS "createdAt",i.updated_at AS "updatedAt",
         i.seen_at AS "seenAt",sb.name AS "seenBy",i.handled_at AS "handledAt",hb.name AS "handledBy",
         i.handled_note AS "handledNote",i.archived_at AS "archivedAt",ab.name AS "archivedBy"
       FROM jdatna.admin_inbox i
       LEFT JOIN jdatna.users sb ON sb.id=i.seen_by
       LEFT JOIN jdatna.users hb ON hb.id=i.handled_by
       LEFT JOIN jdatna.users ab ON ab.id=i.archived_by
       WHERE ${VISIBLE}
         AND ($3='archived')=(i.archived_at IS NOT NULL)
         AND ($3::text IN ('all','archived') OR ($3='open')=(i.handled_at IS NULL))
         AND ($4::text='all' OR i.source=$4)
         AND ($5::timestamptz IS NULL OR i.updated_at<$5)
       ORDER BY (i.handled_at IS NULL) DESC,i.updated_at DESC LIMIT 51`,
      [...visibleParams(user), status, source, before ?? null],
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
