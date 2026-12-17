import { z } from "zod";
import type { SessionUser } from "../lib/types";
import { rateLimit } from "./auth";
import { db } from "./db";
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
  if (v.on)
    await db().query(
      `INSERT INTO jdatna.${table}(producer_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`,
      [v.producer, user.id],
    );
  else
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
      `SELECT p.user_id FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id
       WHERE x.id=$1 AND x.visible AND x.deleted_at IS NULL AND p.status='approved'`,
      [id],
    )
  ).rows[0] as { user_id: string } | undefined;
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
  if (v.on)
    await db().query(
      "INSERT INTO jdatna.product_likes(product_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [v.product, user.id],
    );
  else
    await db().query(
      "DELETE FROM jdatna.product_likes WHERE product_id=$1 AND user_id=$2",
      [v.product, user.id],
    );
  return productLikes(v.product, user);
}
