import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { can } from "../lib/permissions";
import { siteTextDefaults } from "../lib/site-texts";
import { db } from "./db";
import { HttpError } from "./security";

/**
 * «مراقبة التقييمات والمحادثات» (المرحلة 2 من قائمة المالك 2026-11-22، قرار المالك 2026-12-04):
 * - التقييمات: الإدارة ترى كل التقييمات وتُخفي المسيء أو الكاذب بسبب مكتوب، فلا يُحسب في المتوسط
 *   ولا العدد ولا شهادة التميز. لا حذف، ويمكن الإرجاع. كل إخفاء وإرجاع في «سجل النشاطات».
 * - المحادثات: لا تُقرأ كلها. فحص آلي يعلّم الرسالة المشبوهة (رقم جوال، رابط، حساب بنكي، لفظ مسيء)،
 *   فتظهر للإدارة هي وما حولها فقط، ويُسجَّل كل فتح. القواعد والكلمات تُضبط من الإدارة.
 */

export const FLAG_REASONS = ["phone", "link", "bank", "abuse"] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];
type Rules = Record<FlagReason, boolean>;
const KEY_RULES = "moderation.rules";
const KEY_WORDS = "moderation.words";
const DEFAULT_RULES: Rules = {
  phone: true,
  link: true,
  bank: true,
  abuse: true,
};
/** ألفاظ مسيئة شائعة؛ تُعدَّل من الإدارة. */
export const DEFAULT_WORDS = [
  "حمار",
  "كلب",
  "غبي",
  "حقير",
  "تافه",
  "حيوان",
  "زباله",
  "وصخ",
  "نصاب",
  "حرامي",
  "لعنه",
  "يلعن",
];

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** حروف عربية موحّدة بلا تشكيل ولا تطويل، وأرقام لاتينية. */
export function normalizeText(text: string) {
  return text
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

/** أسباب تعليم الرسالة حسب القواعد المفعّلة. */
export function scanMessage(
  body: string,
  rules: Rules = DEFAULT_RULES,
  words: string[] = DEFAULT_WORDS,
): FlagReason[] {
  const text = normalizeText(body);
  // الأرقام بعد حذف الفواصل والمسافات بينها: «05 1234 5678» = 0512345678.
  const digits = text.replace(/(?<=\d)[\s\-.()]+(?=\d)/g, "");
  const reasons: FlagReason[] = [];
  if (
    rules.phone &&
    (/(?:\+|00)?966\s?5\d{8}|(?<!\d)05\d{8}(?!\d)|(?<!\d)5\d{8}(?!\d)/.test(
      digits,
    ) ||
      /واتس|واتساب|whats ?app|wa\.me/.test(text))
  )
    reasons.push("phone");
  if (
    rules.link &&
    /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|sa|me|ly|io|link|shop|store)\b|t\.me\/|snapchat|سناب|انستا|انستق|انستغ|insta|تيك ?توك|tiktok/.test(
      text,
    )
  )
    reasons.push("link");
  if (
    rules.bank &&
    (/sa\d{22}/.test(digits.replace(/\s/g, "")) ||
      /ايبان|iban|رقم الحساب|رقم حسابي|حول(ي|وا)? (لي|على)|تحويل بنكي|stc ?pay|اس تي سي باي/.test(
        text,
      ))
  )
    reasons.push("bank");
  if (rules.abuse) {
    const tokens = new Set(text.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
    const bad = words
      .map((w) => normalizeText(w.trim()))
      .filter(Boolean)
      .some((w) =>
        w.includes(" ")
          ? text.includes(w)
          : tokens.has(w) ||
            [...tokens].some(
              (t) =>
                // «يا كلب» و«والكلب» و«كلاب»: اللفظ نفسه مع أداة تعريف أو حرف عطف.
                t === `ال${w}` ||
                t === `و${w}` ||
                t === `يا${w}` ||
                t === `وال${w}`,
            ),
      );
    if (bad) reasons.push("abuse");
  }
  return reasons;
}

let cache: { rules: Rules; words: string[]; at: number } | null = null;
export function forgetModerationSettings() {
  cache = null;
}
async function settings() {
  if (cache && Date.now() - cache.at < 60_000) return cache;
  const rows = (
    await db().query(
      "SELECT key,value FROM jdatna.site_settings WHERE key=ANY($1)",
      [[KEY_RULES, KEY_WORDS]],
    )
  ).rows as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  let rules = DEFAULT_RULES;
  let words = DEFAULT_WORDS;
  try {
    const raw = get(KEY_RULES);
    if (raw) rules = { ...DEFAULT_RULES, ...JSON.parse(raw) };
  } catch {}
  try {
    const raw = get(KEY_WORDS);
    if (raw) words = JSON.parse(raw);
  } catch {}
  cache = { rules, words, at: Date.now() };
  return cache;
}

/** يُستدعى بعد حفظ رسالة محادثة؛ لا يؤخر المرسل ولا يُفشل الإرسال. */
export async function flagMessage(
  messageId: string,
  conversationId: string,
  body: string,
) {
  try {
    const s = await settings();
    const reasons = scanMessage(body, s.rules, s.words);
    if (!reasons.length) return;
    const added = (
      await db().query(
        `INSERT INTO jdatna.message_flags(message_id,conversation_id,reasons) VALUES($1,$2,$3)
         ON CONFLICT DO NOTHING`,
        [messageId, conversationId, reasons],
      )
    ).rowCount;
    if (added) await notifyModerators(conversationId);
  } catch {}
}

async function notifyModerators(conversationId: string) {
  try {
    const { notifyUser } = await import("./push");
    const { getSiteTexts } = await import("./settings");
    const texts = (await getSiteTexts()) as Record<string, string>;
    const text = (k: "moderation.flagTitle" | "moderation.flagBody") =>
      texts[k] || siteTextDefaults[k];
    const { recordAdminAlert } = await import("./admin-inbox");
    await recordAdminAlert("moderation", {
      title: text("moderation.flagTitle"),
      body: text("moderation.flagBody"),
      url: "/admin/moderation?tab=flags",
      tag: `moderation-${conversationId}`,
    });
    const managers = (
      await db().query(
        `SELECT id FROM jdatna.users WHERE (role='admin' OR 'moderation'=ANY(permissions))
           AND suspended_at IS NULL AND deleted_at IS NULL`,
      )
    ).rows as { id: string }[];
    await Promise.all(
      managers.map((m) =>
        notifyUser(m.id, {
          title: text("moderation.flagTitle"),
          body: text("moderation.flagBody"),
          url: "/admin/moderation?tab=flags",
          // إشعار واحد لكل محادثة يُستبدل بالأحدث.
          tag: `moderation-${conversationId}`,
        }).catch(() => 0),
      ),
    );
  } catch {}
}

function guard(user: SessionUser) {
  if (!can(user, "moderation"))
    throw new HttpError(
      403,
      "مراقبة التقييمات والمحادثات لمن أُعطي قسمها في الإدارة",
    );
}
const audit = (
  userId: string,
  action: string,
  target: string | null,
  details: object,
) =>
  db().query(
    "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id,details) VALUES(gen_random_uuid(),$1,$2,$3,$4)",
    [userId, action, target, JSON.stringify(details)],
  );

/** أرقام الصفحة: المشبوه غير المراجَع، والتقييمات المنخفضة في 30 يومًا، والمخفية. */
export async function moderationCounts(user: SessionUser) {
  guard(user);
  const row = (
    await db().query(
      `SELECT (SELECT count(*) FROM jdatna.message_flags WHERE reviewed_at IS NULL)::int AS flags,
              (SELECT count(*) FROM jdatna.ratings WHERE stars<=2 AND hidden_at IS NULL
                 AND created_at>now()-interval '30 days')::int AS low,
              (SELECT count(*) FROM jdatna.ratings WHERE hidden_at IS NOT NULL)::int AS hidden`,
    )
  ).rows[0];
  return row as { flags: number; low: number; hidden: number };
}

const ratingQuery = z
  .object({
    show: z.enum(["all", "low", "comment", "hidden"]).default("all"),
    kind: z
      .enum(["all", "family", "product", "member", "courier"])
      .default("all"),
    q: z.string().trim().max(80).default(""),
    before: z.iso.datetime().optional(),
  })
  .strict();

/** كل التقييمات، الأحدث أولًا، 50 في الصفحة، باسم المقيِّم والمقيَّم. */
export async function adminRatings(user: SessionUser, input: unknown) {
  guard(user);
  const { show, kind, q, before } = ratingQuery.parse(input);
  const where: string[] = [];
  const args: unknown[] = [];
  const arg = (v: unknown) => {
    args.push(v);
    return `$${args.length}`;
  };
  if (show === "low") where.push("r.stars<=2 AND r.hidden_at IS NULL");
  if (show === "comment") where.push("btrim(r.comment)<>''");
  if (show === "hidden") where.push("r.hidden_at IS NOT NULL");
  if (kind !== "all") where.push(`r.kind=${arg(kind)}`);
  if (before) where.push(`r.created_at<${arg(before)}`);
  if (q) {
    const like = arg(`%${q}%`);
    where.push(
      `(ru.name ILIKE ${like} OR ru.phone ILIKE ${like} OR r.comment ILIKE ${like}
        OR COALESCE(fp.trade_name,fp.name,pr.name,tu.name,'') ILIKE ${like})`,
    );
  }
  const rows = (
    await db().query(
      `SELECT r.id,r.kind,r.target_id AS "targetId",r.stars,r.comment,r.order_id AS "orderId",
              r.created_at AS "createdAt",r.hidden_at AS "hiddenAt",r.hidden_reason AS "hiddenReason",
              ru.name AS "raterName",ru.phone AS "raterPhone",r.rater_role AS "raterRole",
              COALESCE(fp.trade_name,fp.name,pr.name,tu.name,'') AS "targetName",
              COALESCE(fp.slug,pp.slug) AS "familySlug",hu.name AS "hiddenBy"
         FROM jdatna.ratings r
         JOIN jdatna.users ru ON ru.id=r.rater_id
         LEFT JOIN jdatna.producer_profiles fp ON r.kind='family' AND fp.id=r.target_id
         LEFT JOIN jdatna.products pr ON r.kind='product' AND pr.id=r.target_id
         LEFT JOIN jdatna.producer_profiles pp ON pp.id=pr.producer_id
         LEFT JOIN jdatna.users tu ON r.kind IN ('member','courier') AND tu.id=r.target_id
         LEFT JOIN jdatna.users hu ON hu.id=r.hidden_by
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY r.created_at DESC LIMIT 51`,
      args,
    )
  ).rows;
  return { rows: rows.slice(0, 50), more: rows.length > 50 };
}

const hideInput = z
  .object({
    hidden: z.boolean(),
    reason: z.string().trim().max(300).default(""),
  })
  .strict();

/** إخفاء تقييم بسبب، أو إرجاعه. */
export async function setRatingHidden(
  user: SessionUser,
  id: string,
  input: unknown,
) {
  guard(user);
  if (!z.uuid().safeParse(id).success)
    throw new HttpError(404, "التقييم غير موجود");
  const { hidden, reason } = hideInput.parse(input);
  if (hidden && reason.length < 3) throw new HttpError(400, "اكتب سبب الإخفاء");
  const row = (
    await db().query(
      hidden
        ? `UPDATE jdatna.ratings SET hidden_at=now(),hidden_by=$2,hidden_reason=$3 WHERE id=$1
           RETURNING id,stars,kind`
        : `UPDATE jdatna.ratings SET hidden_at=NULL,hidden_by=NULL,hidden_reason='' WHERE id=$1
           RETURNING id,stars,kind`,
      hidden ? [id, user.id, reason] : [id],
    )
  ).rows[0];
  if (!row) throw new HttpError(404, "التقييم غير موجود");
  await audit(user.id, hidden ? "rating.hide" : "rating.show", id, {
    kind: row.kind,
    stars: row.stars,
    reason: hidden ? reason : undefined,
  });
  return { id, hidden };
}

const flagQuery = z
  .object({
    status: z.enum(["open", "reviewed", "all"]).default("open"),
    reason: z.enum(["all", ...FLAG_REASONS]).default("all"),
    before: z.iso.datetime().optional(),
  })
  .strict();

const PARTIES = `JOIN jdatna.conversations c ON c.id=f.conversation_id
         JOIN jdatna.users cu ON cu.id=c.customer_id
         LEFT JOIN jdatna.producer_profiles p ON p.id=c.producer_id
         LEFT JOIN jdatna.users ou ON ou.id=COALESCE(p.user_id,c.courier_id)`;

/** الرسائل المعلَّمة: نص الرسالة المشبوهة وحدها، ومن أرسلها، وطرفا المحادثة. */
export async function adminFlags(user: SessionUser, input: unknown) {
  guard(user);
  const { status, reason, before } = flagQuery.parse(input);
  const where: string[] = [];
  const args: unknown[] = [];
  const arg = (v: unknown) => {
    args.push(v);
    return `$${args.length}`;
  };
  if (status === "open") where.push("f.reviewed_at IS NULL");
  if (status === "reviewed") where.push("f.reviewed_at IS NOT NULL");
  if (reason !== "all") where.push(`${arg(reason)}=ANY(f.reasons)`);
  if (before) where.push(`f.created_at<${arg(before)}`);
  const rows = (
    await db().query(
      `SELECT f.message_id AS id,f.conversation_id AS "conversationId",f.reasons,
              f.created_at AS "createdAt",f.reviewed_at AS "reviewedAt",f.decision,f.note,
              m.body,su.name AS "senderName",su.phone AS "senderPhone",
              (m.sender_id=c.customer_id) AS "fromCustomer",
              cu.name AS "customerName",COALESCE(p.trade_name,p.name,ou.name) AS "otherName",
              ru.name AS "reviewedBy"
         FROM jdatna.message_flags f
         JOIN jdatna.messages m ON m.id=f.message_id
         JOIN jdatna.users su ON su.id=m.sender_id
         ${PARTIES}
         LEFT JOIN jdatna.users ru ON ru.id=f.reviewed_by
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY f.created_at DESC LIMIT 51`,
      args,
    )
  ).rows;
  return { rows: rows.slice(0, 50), more: rows.length > 50 };
}

/** ما حول الرسالة المعلَّمة: ثلاث رسائل قبلها وثلاث بعدها (نص فقط)، ويُسجَّل الفتح. */
export async function flagContext(user: SessionUser, messageId: string) {
  guard(user);
  if (!z.uuid().safeParse(messageId).success)
    throw new HttpError(404, "الرسالة غير موجودة");
  const flag = (
    await db().query(
      `SELECT f.conversation_id,m.created_at,c.customer_id FROM jdatna.message_flags f
         JOIN jdatna.messages m ON m.id=f.message_id
         JOIN jdatna.conversations c ON c.id=f.conversation_id
        WHERE f.message_id=$1`,
      [messageId],
    )
  ).rows[0] as
    | { conversation_id: string; created_at: Date; customer_id: string }
    | undefined;
  if (!flag) throw new HttpError(404, "الرسالة غير موجودة");
  const around = (
    await db().query(
      `(SELECT m.id,m.body,m.created_at AS "createdAt",(m.sender_id=$3) AS "fromCustomer"
          FROM jdatna.messages m WHERE m.conversation_id=$1 AND m.created_at<$2
          ORDER BY m.created_at DESC LIMIT 3)
       UNION ALL
       (SELECT m.id,m.body,m.created_at,(m.sender_id=$3)
          FROM jdatna.messages m WHERE m.conversation_id=$1 AND m.created_at>=$2
          ORDER BY m.created_at LIMIT 4)
       ORDER BY "createdAt"`,
      [flag.conversation_id, flag.created_at, flag.customer_id],
    )
  ).rows;
  await audit(user.id, "moderation.view", messageId, {
    conversation: flag.conversation_id,
  });
  return { messages: around };
}

const reviewInput = z
  .object({
    decision: z.enum(["ok", "warned"]),
    note: z.string().trim().max(300).default(""),
  })
  .strict();

/** قرار الإدارة: «لا مشكلة»، أو «تنبيه المرسل» بإشعار من «نصوص الموقع». */
export async function reviewFlag(
  user: SessionUser,
  messageId: string,
  input: unknown,
) {
  guard(user);
  if (!z.uuid().safeParse(messageId).success)
    throw new HttpError(404, "الرسالة غير موجودة");
  const { decision, note } = reviewInput.parse(input);
  const row = (
    await db().query(
      `UPDATE jdatna.message_flags f SET reviewed_at=now(),reviewed_by=$2,decision=$3,note=$4
         FROM jdatna.messages m WHERE f.message_id=$1 AND m.id=f.message_id
       RETURNING m.sender_id,f.conversation_id`,
      [messageId, user.id, decision, note],
    )
  ).rows[0] as { sender_id: string; conversation_id: string } | undefined;
  if (!row) throw new HttpError(404, "الرسالة غير موجودة");
  if (decision === "warned") {
    try {
      const { notifyFromAdmin } = await import("./admin-inbox");
      const { getSiteTexts } = await import("./settings");
      const texts = (await getSiteTexts()) as Record<string, string>;
      await notifyFromAdmin(
        user,
        "moderation",
        "/admin/moderation?tab=flags",
        row.sender_id,
        {
          title:
            texts["moderation.warnTitle"] ||
            siteTextDefaults["moderation.warnTitle"],
          body:
            texts["moderation.warnBody"] ||
            siteTextDefaults["moderation.warnBody"],
          url: `/messages?c=${row.conversation_id}`,
          tag: `moderation-warn-${row.conversation_id}`,
        },
      );
    } catch {}
  }
  await audit(user.id, "moderation.review", messageId, { decision, note });
  // لا رسائل مشبوهة أخرى مفتوحة في المحادثة: يُعلَّم إشعارها في «صندوق الإشعارات» بمن عالجه.
  const open = (
    await db().query(
      "SELECT 1 FROM jdatna.message_flags WHERE conversation_id=$1 AND reviewed_at IS NULL LIMIT 1",
      [row.conversation_id],
    )
  ).rowCount;
  if (!open) {
    const { handleAdminAlert } = await import("./admin-inbox");
    await handleAdminAlert(
      `moderation-${row.conversation_id}`,
      user,
      decision === "warned" ? "نبّه المرسل" : "لا مشكلة",
    );
  }
  return { id: messageId, decision };
}

/** القواعد المفعّلة وقائمة الألفاظ. */
export async function moderationSettings(user: SessionUser) {
  guard(user);
  const s = await settings();
  return { rules: s.rules, words: s.words };
}

const settingsInput = z
  .object({
    rules: z.object({
      phone: z.boolean(),
      link: z.boolean(),
      bank: z.boolean(),
      abuse: z.boolean(),
    }),
    words: z.array(z.string().trim().min(2).max(40)).max(300),
  })
  .strict();

export async function saveModerationSettings(
  user: SessionUser,
  input: unknown,
) {
  guard(user);
  const { rules, words } = settingsInput.parse(input);
  const unique = [...new Set(words)];
  for (const [key, value] of [
    [KEY_RULES, JSON.stringify(rules)],
    [KEY_WORDS, JSON.stringify(unique)],
  ])
    await db().query(
      `INSERT INTO jdatna.site_settings(key,value,updated_at,updated_by) VALUES($1,$2,now(),$3)
       ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=now(),updated_by=EXCLUDED.updated_by`,
      [key, value, user.id],
    );
  forgetModerationSettings();
  await audit(user.id, "moderation.settings", null, {
    rules,
    words: unique.length,
  });
  return { rules, words: unique };
}
