import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { storageConfigured } from "./auth";
import {
  encryptDocument,
  decryptDocument,
  validateDocument,
  HttpError,
} from "./security";
import { db } from "./db";
import { documentType } from "./validation";
export function storage() {
  if (!storageConfigured())
    throw new HttpError(503, "تخزين المستندات الخاص غير مهيأ");
  if (
    process.env.S3_ENDPOINT &&
    !process.env.S3_ENDPOINT.startsWith("https://") &&
    process.env.NODE_ENV === "production"
  )
    throw new HttpError(503, "إعداد التخزين غير آمن");
  return new S3Client({
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID!,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    },
  });
}
const encryptionKey = () =>
  Buffer.from(process.env.DOCUMENT_ENCRYPTION_KEY!, "hex");
/**
 * رفع ملف مشفّر إلى التخزين الخاص (R2). كان هذا النص مكررًا في سبعة مواضع (مراجعة التكرار 2026-12-18).
 * `timeout` بالمللي ثانية؛ 0 بلا حد (المستندات الكبيرة كما كانت).
 */
export async function putPrivate(key: string, data: Buffer, timeout = 15000) {
  await storage().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: encryptDocument(data, encryptionKey()),
      ContentType: "application/octet-stream",
      ServerSideEncryption: "AES256",
    }),
    timeout ? { abortSignal: AbortSignal.timeout(timeout) } : undefined,
  );
}
/** قراءة ملف مشفّر وفك تشفيره؛ null إن لم يكن له محتوى. */
export async function getPrivate(key: string, timeout = 15000) {
  const result = await storage().send(
    new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }),
    timeout ? { abortSignal: AbortSignal.timeout(timeout) } : undefined,
  );
  if (!result.Body) return null;
  return decryptDocument(
    Buffer.from(await result.Body.transformToByteArray()),
    encryptionKey(),
  );
}
/** مقاسات المصغّرات المحفوظة بجانب الصورة (تطابق THUMB_WIDTHS في media.ts). */
const SAVED_THUMB_WIDTHS = [160, 240, 320, 440, 480, 960];
const IMAGE_PREFIXES = ["private/product-images/", "private/photo-library/"];
/** مفتاح مصغّر صورة في التخزين: بجانب أصلها، فيُحذف بحذفه. */
export function thumbKey(objectKey: string, width: number) {
  return `thumbs/${objectKey}/${width}`;
}
function savedThumbKeys(key: string) {
  return IMAGE_PREFIXES.some((p) => key.startsWith(p))
    ? SAVED_THUMB_WIDTHS.map((w) => thumbKey(key, w))
    : [];
}
/** حذف ملفات من التخزين الخاص؛ تعذّر الحذف (أو التخزين غير مهيأ) لا يغيّر النتيجة. */
export async function dropPrivate(...keys: (string | null | undefined)[]) {
  // صورة منتج أو مكتبة: تُحذف مصغّراتها المحفوظة معها، فلا يبقى منها شيء (2026-12-23).
  const list = keys
    .filter((k): k is string => Boolean(k))
    .flatMap((k) => [k, ...savedThumbKeys(k)]);
  if (!list.length) return;
  try {
    const client = storage();
    await Promise.all(
      list.map((Key) =>
        client
          .send(
            new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key }),
            { abortSignal: AbortSignal.timeout(15000) },
          )
          .catch(() => {}),
      ),
    );
  } catch {
    // التخزين غير مهيأ في هذه البيئة.
  }
}
export async function uploadDocument(
  userId: string,
  file: File,
  typeValue: string,
) {
  const type = documentType.parse(typeValue);
  if (file.size > 10 * 1024 * 1024)
    throw new HttpError(400, "الحد الأعلى للملف 10 ميجابايت");
  const data = Buffer.from(await file.arrayBuffer());
  validateDocument(data, file.type);
  const id = randomUUID(),
    key = "private/documents/" + id;
  await putPrivate(key, data, 0);
  try {
    await db().query(
      "INSERT INTO jdatna.producer_documents(id,user_id,type,object_key,mime,size) VALUES($1,$2,$3,$4,$5,$6)",
      [id, userId, type, key, file.type, file.size],
    );
  } catch (error) {
    await dropPrivate(key);
    throw error;
  }
  return { id };
}
/**
 * تنزيل مستند خاص: لمن يراجع الأسر، أو لصاحب المستند نفسه (الأسرة ترى ما رفعته).
 * غيرهما يرى «غير موجود» حتى لا يُعرف وجوده.
 */
export async function downloadDocument(
  id: string,
  actorId: string,
  reviewer = false,
) {
  const doc = (
    await db().query("SELECT * FROM jdatna.producer_documents WHERE id=$1", [
      id,
    ])
  ).rows[0];
  if (!doc || (!reviewer && doc.user_id !== actorId))
    throw new HttpError(404, "المستند غير موجود");
  const data = await getPrivate(doc.object_key, 0);
  if (!data) throw new HttpError(404, "المستند غير موجود");
  await db().query(
    "INSERT INTO jdatna.admin_audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)",
    [randomUUID(), actorId, "document.download", id],
  );
  return { data, mime: doc.mime };
}
