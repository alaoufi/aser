import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { rateLimit } from "./auth";
import { db } from "./db";
import { knownName } from "../lib/member-name";
import { HttpError } from "./security";

/**
 * متابعة الأسرة والإعجاب بها (طلب المالك 2026-12-17): أي عضو مسجّل يتابع الأسرة ويعجب بها مرة واحدة،
 * ويتراجع متى شاء. الأعداد ظاهرة للجميع في صفحة الأسرة. صاحب الأسرة لا يتابع أسرته ولا يعجب بها.
 */
const TABLE = { follow: "family_follows", like: "family_likes" } as const;

async function approvedFamily(id: string) {
  const row = (
    await db().query(
      "SELECT user_id FROM jdatna.producer_profiles WHERE id=$1 AND status='approved'",
      [id],
    )
  ).rows[0] as { user_id: string } | undefined;
  if (!row) throw new HttpError(404, "الأسرة غير موجودة");
  return row;
}

export async function familySocial(
  producerId: string,
  user: SessionUser | null,
) {
  const id = z.uuid().parse(producerId);
  const family = await approvedFamily(id);
  const row = (
    await db().query(
      `SELECT (SELECT count(*)::int FROM jdatna.family_follows WHERE producer_id=$1) AS followers,
              (SELECT count(*)::int FROM jdatna.family_likes WHERE producer_id=$1) AS likes,
              EXISTS(SELECT 1 FROM jdatna.family_follows WHERE producer_id=$1 AND user_id=$2) AS following,
              EXISTS(SELECT 1 FROM jdatna.family_likes WHERE producer_id=$1 AND user_id=$2) AS liked`,
      [id, user?.id ?? null],
    )
  ).rows[0] as {
    followers: number;
    likes: number;
    following: boolean;
    liked: boolean;
  };
  return { ...row, own: Boolean(user && user.id === family.user_id) };
}

export async function setFamilySocial(user: SessionUser, input: unknown) {
  const v = z
    .object({
      producer: z.uuid(),
      kind: z.enum(["follow", "like"]),
      on: z.boolean(),
    })
    .strict()
    .parse(input);
  await rateLimit("family-social:" + user.id, 120, 3600);
  const family = await approvedFamily(v.producer);
  if (family.user_id === user.id)
    throw new HttpError(400, "لا تتابع أسرتك ولا تعجب بها من حسابك نفسه");
  const table = TABLE[v.kind];
  if (v.on) {
    const added = (
      await db().query(
        `INSERT INTO jdatna.${table}(producer_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
        [v.producer, user.id],
      )
    ).rowCount;
    // الإشعار لا يؤخر الزر.
    if (added)
      void notifyFan(family.user_id, v.kind, user, {
        tag: `fan-${v.kind}-${v.producer}-${user.id}`,
      });
  } else
    await db().query(
      `DELETE FROM jdatna.${table} WHERE producer_id=$1 AND user_id=$2`,
      [v.producer, user.id],
    );
  return familySocial(v.producer, user);
}

/** منتج ظاهر لأسرة معتمدة، مع صاحبه. */
async function visibleProduct(id: string) {
  const row = (
    await db().query(
      `SELECT p.user_id,x.name FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id
       WHERE x.id=$1 AND x.visible AND x.deleted_at IS NULL AND p.status='approved'`,
      [id],
    )
  ).rows[0] as { user_id: string; name: string } | undefined;
  if (!row) throw new HttpError(404, "المنتج غير موجود");
  return row;
}

/** الإعجاب بالمنتج (طلب المالك 2026-12-17): العدد للجميع، والإعجاب للعضو المسجّل مرة واحدة. */
export async function productLikes(
  productId: string,
  user: SessionUser | null,
) {
  const id = z.uuid().parse(productId);
  const product = await visibleProduct(id);
  const row = (
    await db().query(
      `SELECT (SELECT count(*)::int FROM jdatna.product_likes WHERE product_id=$1) AS likes,
              EXISTS(SELECT 1 FROM jdatna.product_likes WHERE product_id=$1 AND user_id=$2) AS liked`,
      [id, user?.id ?? null],
    )
  ).rows[0] as { likes: number; liked: boolean };
  return { ...row, own: Boolean(user && user.id === product.user_id) };
}

export async function setProductLike(user: SessionUser, input: unknown) {
  const v = z
    .object({ product: z.uuid(), on: z.boolean() })
    .strict()
    .parse(input);
  await rateLimit("family-social:" + user.id, 120, 3600);
  const product = await visibleProduct(v.product);
  if (product.user_id === user.id)
    throw new HttpError(400, "لا تعجب بمنتجك من حسابك نفسه");
  if (v.on) {
    const added = (
      await db().query(
        "INSERT INTO jdatna.product_likes(product_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [v.product, user.id],
      )
    ).rowCount;
    if (added)
      void notifyFan(product.user_id, "like", user, {
        product: product.name,
        tag: `fan-product-${v.product}-${user.id}`,
      });
  } else
    await db().query(
      "DELETE FROM jdatna.product_likes WHERE product_id=$1 AND user_id=$2",
      [v.product, user.id],
    );
  return productLikes(v.product, user);
}

/** أنواع الإشعارات التي تستطيع الأسرة إيقافها (طلب المالك 2026-12-18). */
const MUTE_KINDS = ["rating", "like", "follow"] as const;
export type MuteKind = (typeof MUTE_KINDS)[number];

/** هل أوقف العضو هذا النوع من الإشعارات؟ الخطأ لا يمنع الإشعار. */
export async function isMuted(userId: string, kind: MuteKind) {
  try {
    return Boolean(
      (
        await db().query(
          "SELECT 1 FROM jdatna.notification_mutes WHERE user_id=$1 AND kind=$2",
          [userId, kind],
        )
      ).rowCount,
    );
  } catch {
    return false;
  }
}

/**
 * إشعار الأسرة بإعجاب أو متابعة جديدة باسم العضو (طلب المالك 2026-12-18)، ما لم توقفه. يُرسل عند
 * الإعجاب أو المتابعة الجديدة فقط، والوسم لكل عضو فلا يتكرر غير المقروء بالتراجع والإعادة. لا يُفشل العملية.
 */
async function notifyFan(
  ownerId: string,
  kind: "like" | "follow",
  fan: SessionUser,
  n: { tag: string; product?: string },
) {
  try {
    if (await isMuted(ownerId, kind)) return;
    const { msg } = await import("./messages");
    const { notifyUser } = await import("./push");
    const vars = {
      name: knownName(fan.name) || "عضو",
      product: n.product ?? "",
    };
    await notifyUser(ownerId, {
      title: await msg(
        kind === "follow" ? "fans.notify.followTitle" : "fans.notify.likeTitle",
        vars,
      ),
      body: await msg(
        kind === "follow"
          ? "fans.notify.follow"
          : n.product
            ? "fans.notify.likeProduct"
            : "fans.notify.like",
        vars,
      ),
      url: "/dashboard/fans",
      tag: n.tag,
    });
  } catch {
    // الإشعار مكمّل.
  }
}

async function ownFamily(user: SessionUser) {
  const family = (
    await db().query(
      "SELECT id FROM jdatna.producer_profiles WHERE user_id=$1",
      [user.id],
    )
  ).rows[0] as { id: string } | undefined;
  if (!family) throw new HttpError(404, "لا يوجد ملف أسرة منتجة لهذا الحساب");
  return family.id;
}

type Fan = { name: string; at: string };
/**
 * لوحة الأسرة ← «المعجبون والمتابعون» (طلب المالك 2026-12-18): أسماء المتابعين والمعجبين بالأسرة
 * وبمنتجاتها الأحدث فالأقدم (حتى 500 لكل قائمة)، والإشعارات الموقوفة. للأسرة صاحبة الحساب فقط.
 */
export async function familyFans(user: SessionUser) {
  const id = await ownFamily(user);
  const list = (sql: string) =>
    db()
      .query(sql, [id])
      .then((r) => r.rows);
  const [followers, likes, productLikes, mutes] = await Promise.all([
    list(
      `SELECT u.name,f.created_at AS at FROM jdatna.family_follows f JOIN jdatna.users u ON u.id=f.user_id
        WHERE f.producer_id=$1 ORDER BY f.created_at DESC LIMIT 500`,
    ),
    list(
      `SELECT u.name,f.created_at AS at FROM jdatna.family_likes f JOIN jdatna.users u ON u.id=f.user_id
        WHERE f.producer_id=$1 ORDER BY f.created_at DESC LIMIT 500`,
    ),
    list(
      `SELECT u.name,l.created_at AS at,x.id AS "productId",x.name AS product
         FROM jdatna.product_likes l JOIN jdatna.products x ON x.id=l.product_id JOIN jdatna.users u ON u.id=l.user_id
        WHERE x.producer_id=$1 AND x.deleted_at IS NULL ORDER BY l.created_at DESC LIMIT 500`,
    ),
    db()
      .query("SELECT kind FROM jdatna.notification_mutes WHERE user_id=$1", [
        user.id,
      ])
      .then((r) => r.rows.map((m) => m.kind as MuteKind)),
  ]);
  return {
    followers: followers as Fan[],
    likes: likes as Fan[],
    productLikes: productLikes as (Fan & {
      productId: string;
      product: string;
    })[],
    mutes,
  };
}

/** تشغيل إشعار من الثلاثة أو إيقافه: on=true يعني أن الإشعار يصل. */
export async function setNotificationMute(user: SessionUser, input: unknown) {
  const v = z
    .object({ kind: z.enum(MUTE_KINDS), on: z.boolean() })
    .strict()
    .parse(input);
  await ownFamily(user);
  await db().query(
    v.on
      ? "DELETE FROM jdatna.notification_mutes WHERE user_id=$1 AND kind=$2"
      : "INSERT INTO jdatna.notification_mutes(user_id,kind) VALUES($1,$2) ON CONFLICT DO NOTHING",
    [user.id, v.kind],
  );
  return familyFans(user);
}
