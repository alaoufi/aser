import sharp from "sharp";
import { randomUUID } from "node:crypto";
import type { SessionUser } from "../lib/types";
import { db, transaction } from "./db";
import { can, canAny } from "../lib/permissions";
import { dropPrivate, getPrivate, putPrivate, thumbKey } from "./storage";
import { HttpError, validateDocument } from "./security";
export async function prepareProductImage(file: File) {
  if (file.size > 5 * 1024 * 1024)
    throw new HttpError(400, "الحد الأعلى للصورة 5 ميجابايت");
  if (!["image/jpeg", "image/png"].includes(file.type))
    throw new HttpError(400, "الصورة يجب أن تكون JPEG أو PNG");
  const input = Buffer.from(await file.arrayBuffer());
  validateDocument(input, file.type);
  try {
    return await sharp(input, {
      limitInputPixels: 20_000_000,
      failOn: "warning",
      animated: false,
    })
      .rotate()
      .resize({
        width: 2000,
        height: 2000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    throw new HttpError(
      400,
      "تعذر قراءة الصورة، استخدم صورة JPEG أو PNG سليمة",
    );
  }
}
export async function uploadProductImage(
  user: SessionUser,
  productId: string,
  file: File,
) {
  const owned = (
    await db().query(
      "SELECT x.id FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE x.id=$1 AND p.user_id=$2 AND p.status NOT IN ('suspended','rejected')",
      [productId, user.id],
    )
  ).rows[0];
  if (!owned) throw new HttpError(404, "المنتج غير موجود أو غير قابل للتعديل");
  const data = await prepareProductImage(file);
  const id = randomUUID(),
    key = "private/product-images/" + id,
    imageUrl = "/api/media/" + id;
  await putPrivate(key, data);
  let old: { id: string; object_key: string | null } | undefined;
  try {
    await transaction(async (connection) => {
      const current = (
        await connection.query(
          "SELECT x.image_url FROM jdatna.products x JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE x.id=$1 AND p.user_id=$2 AND p.status NOT IN ('suspended','rejected') FOR UPDATE OF x",
          [productId, user.id],
        )
      ).rows[0];
      if (!current)
        throw new HttpError(404, "المنتج غير موجود أو غير قابل للتعديل");
      if (current.image_url?.startsWith("/api/media/"))
        old = (
          await connection.query(
            "SELECT id,object_key FROM jdatna.product_media WHERE product_id=$1 AND url=$2",
            [productId, current.image_url],
          )
        ).rows[0];
      await connection.query(
        "INSERT INTO jdatna.product_media(id,product_id,url,kind,object_key,mime,size) VALUES($1,$2,$3,'image',$4,'image/webp',$5)",
        [id, productId, imageUrl, key, data.length],
      );
      await connection.query(
        "UPDATE jdatna.products SET image_url=$2,updated_at=now() WHERE id=$1",
        [productId, imageUrl],
      );
      if (old)
        await connection.query("DELETE FROM jdatna.product_media WHERE id=$1", [
          old.id,
        ]);
    });
  } catch (error) {
    await dropPrivate(key);
    throw error;
  }
  await dropPrivate(old?.object_key);
  return { imageUrl };
}
export async function productImage(id: string, user: SessionUser | null) {
  let media = (
    await db().query(
      "SELECT m.object_key,m.mime,p.user_id,p.status,x.visible FROM jdatna.product_media m JOIN jdatna.products x ON x.id=m.product_id JOIN jdatna.producer_profiles p ON p.id=x.producer_id WHERE m.id=$1 AND m.object_key IS NOT NULL",
      [id],
    )
  ).rows[0];
  if (!media) {
    // صورة من مكتبة الأسرة.
    const { libraryMedia } = await import("./library");
    const photo = await libraryMedia(id, user);
    if (photo)
      media = {
        object_key: photo.objectKey,
        mime: photo.mime,
        status: "approved",
        visible: photo.shared,
        user_id: photo.userId,
      };
  }
  // الصورة «عامة» إن كانت لمنتج ظاهر من أسرة معتمدة: تُخزَّن مؤقتًا في المتصفح ولا تحتاج جلسة.
  const shared = Boolean(media && media.status === "approved" && media.visible);
  if (
    !media ||
    !(
      shared ||
      user?.id === media.user_id ||
      can(user, "products") ||
      canAny(user, "approvals", "producers")
    )
  )
    throw new HttpError(404, "الصورة غير موجودة");
  const objectKey = media.object_key as string;
  return {
    objectKey,
    mime: media.mime as string,
    shared,
    /** الأصل من التخزين، يُنزَّل عند الحاجة فقط: المصغّر الجاهز لا يحتاجه (2026-12-23). */
    original: async () => {
      const data = await getPrivate(objectKey);
      if (!data) throw new HttpError(404, "الصورة غير موجودة");
      return data;
    },
  };
}

/**
 * مقاسات المصغّرات المسموحة (عرضًا بالبكسل): البطاقات 160 أو 320 أو 480 حسب الشاشة (سرعة الجوال، 2026-12-23:
 * بطاقة الجوال بعرض ~120px كانت تنزّل 480)، والجداول 240، وصفحة المنتج 960.
 */
export const THUMB_WIDTHS = [160, 240, 320, 440, 480, 960] as const;
/**
 * مقاسات بطاقة المنتج: تُقص 4:3 من الوسط كما تعرضها البطاقة (object-fit: cover)، فلا يُنزَّل ما لا يظهر
 * (2026-12-23: الصورة الطولية كانت تُرسل كاملة والبطاقة تعرض ربعها). الشكل في البطاقة لا يتغير.
 */
export const CARD_WIDTHS = [160, 320, 440] as const;
const thumbs = new Map<string, Buffer>();
let thumbBytes = 0;
const THUMB_CACHE_BYTES = 48 * 1024 * 1024;
/**
 * مصغّر WebP لصورة عامة (مراجعة 2026-12-18: صور 2000px كانت تُعرض بعرض 120px).
 * يُحفظ في ذاكرة محدودة (48MB، الأقدم يخرج أولًا) حتى لا يُعاد التصغير مع كل طلب.
 */
export async function thumbnail(
  id: string,
  width: number,
  source: Buffer | (() => Promise<Buffer>),
  /** مفتاح الأصل في التخزين: المصغّر يُحفظ بجانبه فيبقى بعد إعادة تشغيل الخادم مع كل نشر. */
  objectKey?: string,
) {
  const key = id + ":" + width;
  const hit = thumbs.get(key);
  if (hit) {
    thumbs.delete(key);
    thumbs.set(key, hit);
    return hit;
  }
  if (objectKey) {
    const saved = await getPrivate(thumbKey(objectKey, width)).catch(
      () => null,
    );
    if (saved) return remember(key, saved);
  }
  const data = typeof source === "function" ? await source() : source;
  const card = (CARD_WIDTHS as readonly number[]).includes(width);
  const out = await sharp(data, { limitInputPixels: 20_000_000 })
    .resize(
      card
        ? {
            width,
            height: Math.round((width * 3) / 4),
            fit: "cover",
            position: "centre",
            withoutEnlargement: true,
          }
        : { width, withoutEnlargement: true },
    )
    .webp({ quality: card ? 72 : 78 })
    .toBuffer();
  // يُحفظ في التخزين دون انتظار؛ تعذّر الحفظ لا يمنع الرد.
  if (objectKey)
    void putPrivate(thumbKey(objectKey, width), out).catch(() => {});
  return remember(key, out);
}
/** ذاكرة محدودة للمصغّرات (الأقدم يخرج أولًا). */
function remember(key: string, out: Buffer) {
  thumbs.set(key, out);
  thumbBytes += out.length;
  for (const [k, v] of thumbs) {
    if (thumbBytes <= THUMB_CACHE_BYTES) break;
    thumbs.delete(k);
    thumbBytes -= v.length;
  }
  return out;
}
