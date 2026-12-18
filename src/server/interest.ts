import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { knownName } from "../lib/member-name";
import { rateLimit } from "./auth";
import { db, transaction } from "./db";
import { HttpError } from "./security";

/**
 * «قائمة المهتمين مع أسرة …» (طلب المالك 2026-12-18): قائمة عملاء الأسرة، منفصلة عن المتابعين.
 * - العميل ينضم بنفسه لقائمة أي أسرة، ويخرج متى شاء.
 * - الأسرة تدعو من تعامل معها (طلب أو محادثة أو متابعة أو إعجاب)، ومع كل طلب منتج تصل العميل دعوة؛
 *   ولا يدخل القائمة إلا إن قبل. من رفض أو خرج لا تُعاد دعوته تلقائيًا.
 * - الأسرة ترسل لقائمتها رسالة (منتج جديد أو تسويق) بحد يومي من الإعدادات (رسالة واحدة افتراضيًا).
 */
type Status = "member" | "invited" | "declined";

async function publicFamily(id: string) {
  const row = (
    await db().query(
      `SELECT id,user_id,slug,COALESCE(trade_name,name) AS name FROM jdatna.producer_profiles
        WHERE id=$1 AND status='approved' AND NOT review_only`,
      [id],
    )
  ).rows[0] as
    { id: string; user_id: string; slug: string; name: string } | undefined;
  if (!row) throw new HttpError(404, "الأسرة غير موجودة");
  return row;
}

async function ownFamily(user: SessionUser) {
  const row = (
    await db().query(
      `SELECT id,slug,COALESCE(trade_name,name) AS name FROM jdatna.producer_profiles
        WHERE user_id=$1 AND status='approved'`,
      [user.id],
    )
  ).rows[0] as { id: string; slug: string; name: string } | undefined;
  if (!row)
    throw new HttpError(404, "قائمة المهتمين للأسرة المعتمدة صاحبة الحساب");
  return row;
}

async function statusOf(producerId: string, userId: string) {
  return (
    ((
      await db().query(
        "SELECT status FROM jdatna.interest_members WHERE producer_id=$1 AND user_id=$2",
        [producerId, userId],
      )
    ).rows[0]?.status as Status | undefined) ?? null
  );
}

/** حال العضو مع قائمة الأسرة (لصفحة الأسرة)، وعدد المنضمين. */
export async function interestState(
  producerId: string,
  user: SessionUser | null,
) {
  const id = z.uuid().parse(producerId);
  const family = await publicFamily(id);
  const [status, count] = await Promise.all([
    user ? statusOf(id, user.id) : Promise.resolve(null),
    db()
      .query(
        "SELECT count(*)::int AS n FROM jdatna.interest_members WHERE producer_id=$1 AND status='member'",
        [id],
      )
      .then((r) => r.rows[0].n as number),
  ]);
  return {
    family: family.name,
    status,
    members: count,
    own: Boolean(user && user.id === family.user_id),
  };
}

/** العضو ينضم أو يخرج أو يرفض الدعوة. الخروج والرفض يمنعان دعوته تلقائيًا بعدها. */
export async function setInterest(user: SessionUser, input: unknown) {
  const v = z
    .object({ producer: z.uuid(), join: z.boolean() })
    .strict()
    .parse(input);
  await rateLimit("interest:" + user.id, 120, 3600);
  const family = await publicFamily(v.producer);
  if (family.user_id === user.id)
    throw new HttpError(400, "لا تنضم لقائمة أسرتك من حسابك نفسه");
  await db().query(
    `INSERT INTO jdatna.interest_members(producer_id,user_id,status,joined_at,updated_at)
     VALUES($1,$2,$3,CASE WHEN $3='member' THEN now() END,now())
     ON CONFLICT(producer_id,user_id) DO UPDATE SET status=EXCLUDED.status,updated_at=now(),
       joined_at=CASE WHEN EXCLUDED.status='member' THEN COALESCE(jdatna.interest_members.joined_at,now()) ELSE jdatna.interest_members.joined_at END`,
    [v.producer, user.id, v.join ? "member" : "declined"],
  );
  return interestState(v.producer, user);
}

/**
 * يدعو عضوًا لقائمة الأسرة: إشعار «تدعوك أسرة … لقائمة المهتمين». لا يُدعى من في القائمة أو تنتظره
 * دعوة، ولا من رفض أو خرج إلا إن دعته الأسرة بنفسها (manual). لا يُفشل الطلب الذي استدعاه.
 */
async function invite(
  producerId: string,
  userId: string,
  family: { name: string; slug: string },
  manual: boolean,
) {
  const changed = (
    await db().query(
      `INSERT INTO jdatna.interest_members(producer_id,user_id,status,invited_at,updated_at)
       VALUES($1,$2,'invited',now(),now())
       ON CONFLICT(producer_id,user_id) DO UPDATE SET status='invited',invited_at=now(),updated_at=now()
         WHERE jdatna.interest_members.status='declined' AND $3::boolean`,
      [producerId, userId, manual],
    )
  ).rowCount;
  if (!changed) return false;
  const { msg } = await import("./messages");
  const { notifyUser } = await import("./push");
  void notifyUser(userId, {
    title: await msg("interest.invite.title", { family: family.name }),
    body: await msg("interest.invite.body", {
      family: family.name,
      list: await msg("interest.name"),
    }),
    url: `/producers/${family.slug}?interest=invite`,
    tag: `interest-invite-${producerId}`,
  }).catch(() => 0);
  return true;
}

/** مع كل طلب منتج: دعوة العميل لقائمة الأسرة إن لم يكن فيها ولم يرفضها. لا يرمي. */
export async function inviteAfterOrder(userId: string, producerId: string) {
  try {
    const family = await publicFamily(producerId);
    if (family.user_id === userId) return;
    await invite(producerId, userId, family, false);
  } catch {
    // الدعوة مكمّلة للطلب.
  }
}

/** من تعامل مع الأسرة: طلب منها، أو حادثها، أو تابعها، أو أعجب بها أو بمنتجها. */
const contactsSql = `
  SELECT o.user_id AS id FROM jdatna.order_requests o WHERE o.producer_id=$1 AND o.user_id IS NOT NULL
  UNION SELECT c.customer_id FROM jdatna.conversations c WHERE c.producer_id=$1 AND c.deleted_at IS NULL
  UNION SELECT f.user_id FROM jdatna.family_follows f WHERE f.producer_id=$1
  UNION SELECT l.user_id FROM jdatna.family_likes l WHERE l.producer_id=$1
  UNION SELECT pl.user_id FROM jdatna.product_likes pl JOIN jdatna.products x ON x.id=pl.product_id WHERE x.producer_id=$1`;

/** الأسرة تدعو عميلًا تعامل معها. */
export async function inviteContact(user: SessionUser, input: unknown) {
  const v = z.object({ user: z.uuid() }).strict().parse(input);
  await rateLimit("interest-invite:" + user.id, 200, 86400);
  const family = await ownFamily(user);
  const known = (
    await db().query(`SELECT 1 FROM (${contactsSql}) k WHERE k.id=$2`, [
      family.id,
      v.user,
    ])
  ).rowCount;
  if (!known || v.user === user.id)
    throw new HttpError(404, "تدعو لقائمتك من تعامل مع أسرتك فقط");
  const status = await statusOf(family.id, v.user);
  if (status === "member") throw new HttpError(409, "العميل في قائمتك");
  await invite(family.id, v.user, family, true);
  return familyInterest(user);
}

async function perDay() {
  const { settingValues } = await import("./admin-settings");
  return (await settingValues())["interest.perDay"];
}

/** لوحة الأسرة ← «قائمة المهتمين»: المنضمون والمدعوون ومن تعامل معها، والرسائل، والمتبقي اليوم. */
export async function familyInterest(user: SessionUser) {
  const family = await ownFamily(user);
  const [rows, contacts, sent, limit, products] = await Promise.all([
    db().query(
      `SELECT u.id,u.name,m.status,COALESCE(m.joined_at,m.invited_at,m.updated_at) AS at
         FROM jdatna.interest_members m JOIN jdatna.users u ON u.id=m.user_id
        WHERE m.producer_id=$1 AND m.status IN ('member','invited') AND u.deleted_at IS NULL
        ORDER BY m.status,at DESC LIMIT 1000`,
      [family.id],
    ),
    db().query(
      `SELECT u.id,u.name FROM (${contactsSql}) k JOIN jdatna.users u ON u.id=k.id
        WHERE u.deleted_at IS NULL AND u.id<>$2 AND NOT u.review_account
          AND NOT EXISTS(SELECT 1 FROM jdatna.interest_members m WHERE m.producer_id=$1 AND m.user_id=u.id AND m.status IN ('member','invited'))
        ORDER BY u.name LIMIT 300`,
      [family.id, user.id],
    ),
    db().query(
      `SELECT b.id,b.title,b.body,b.recipients,b.created_at AS "createdAt",x.name AS product
         FROM jdatna.interest_broadcasts b LEFT JOIN jdatna.products x ON x.id=b.product_id
        WHERE b.producer_id=$1 ORDER BY b.created_at DESC LIMIT 30`,
      [family.id],
    ),
    perDay(),
    db().query(
      `SELECT id,name FROM jdatna.products WHERE producer_id=$1 AND visible AND deleted_at IS NULL
        ORDER BY created_at DESC LIMIT 100`,
      [family.id],
    ),
  ]);
  const today = (
    await db().query(
      `SELECT count(*)::int AS n FROM jdatna.interest_broadcasts
        WHERE producer_id=$1 AND (created_at AT TIME ZONE 'Asia/Riyadh')::date=(now() AT TIME ZONE 'Asia/Riyadh')::date`,
      [family.id],
    )
  ).rows[0].n as number;
  const name = (n: string) => knownName(n);
  return {
    family: family.name,
    members: rows.rows
      .filter((r) => r.status === "member")
      .map((r) => ({ id: r.id, name: name(r.name), at: r.at })),
    invited: rows.rows
      .filter((r) => r.status === "invited")
      .map((r) => ({ id: r.id, name: name(r.name), at: r.at })),
    contacts: contacts.rows.map((r) => ({ id: r.id, name: name(r.name) })),
    sent: sent.rows,
    products: products.rows as { id: string; name: string }[],
    remaining: Math.max(0, limit - today),
    perDay: limit,
  };
}

const broadcastSchema = z
  .object({
    title: z.string().trim().min(1, "اكتب عنوان الرسالة").max(120),
    body: z.string().trim().min(1, "اكتب نص الرسالة").max(1000),
    product: z.uuid().nullish(),
  })
  .strict();

/** رسالة الأسرة لقائمتها: إشعار لكل منضم يفتح المنتج أو صفحة الأسرة. بحد يومي. */
export async function sendInterestMessage(user: SessionUser, input: unknown) {
  const v = broadcastSchema.parse(input);
  const family = await ownFamily(user);
  const limit = await perDay();
  const { id, recipients, product } = await transaction(async (client) => {
    // طلبان متزامنان لا يتجاوزان الحد.
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      "interest-send:" + family.id,
    ]);
    const today = (
      await client.query(
        `SELECT count(*)::int AS n FROM jdatna.interest_broadcasts
          WHERE producer_id=$1 AND (created_at AT TIME ZONE 'Asia/Riyadh')::date=(now() AT TIME ZONE 'Asia/Riyadh')::date`,
        [family.id],
      )
    ).rows[0].n as number;
    if (today >= limit)
      throw new HttpError(
        429,
        "وصلت حد رسائل اليوم لقائمة المهتمين، أرسل غدًا",
      );
    let product: string | null = null;
    if (v.product) {
      const ok = (
        await client.query(
          "SELECT 1 FROM jdatna.products WHERE id=$1 AND producer_id=$2 AND visible AND deleted_at IS NULL",
          [v.product, family.id],
        )
      ).rowCount;
      if (!ok) throw new HttpError(404, "المنتج غير موجود");
      product = v.product;
    }
    const users = (
      await client.query(
        `SELECT m.user_id FROM jdatna.interest_members m JOIN jdatna.users u ON u.id=m.user_id
          WHERE m.producer_id=$1 AND m.status='member' AND u.deleted_at IS NULL`,
        [family.id],
      )
    ).rows.map((r) => r.user_id as string);
    if (!users.length) throw new HttpError(400, "لا أحد في قائمة المهتمين بعد");
    const id = randomUUID();
    await client.query(
      `INSERT INTO jdatna.interest_broadcasts(id,producer_id,title,body,product_id,recipients)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [id, family.id, v.title, v.body, product, users.length],
    );
    return { id, recipients: users, product };
  });
  void (async () => {
    const { msg } = await import("./messages");
    const { notifyUser } = await import("./push");
    const title = await msg("interest.message.title", {
      family: family.name,
      title: v.title,
    });
    const payload = {
      title,
      body: v.body.length > 140 ? `${v.body.slice(0, 140)}…` : v.body,
      url: product ? `/products/${product}` : `/producers/${family.slug}`,
      tag: `interest-${id}`,
    };
    for (let i = 0; i < recipients.length; i += 5)
      await Promise.all(
        recipients
          .slice(i, i + 5)
          .map((u) => notifyUser(u, payload).catch(() => 0)),
      );
  })();
  return { delivered: recipients.length, ...(await familyInterest(user)) };
}
