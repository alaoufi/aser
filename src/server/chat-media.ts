import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { storageConfigured } from "./auth";
import { decryptDocument, encryptDocument, HttpError } from "./security";
import { storage } from "./storage";

/**
 * ملفات المحادثات (الصوت والصور) في التخزين الخاص (R2) مشفّرة كصور المنتجات (طلب المالك 2026-12-08).
 * إن لم يُهيأ التخزين (بيئة التطوير والاختبار) تبقى في قاعدة البيانات كما كان الصوت.
 */
export type StoredMedia = { data: Buffer | null; objectKey: string | null };

const key = () => Buffer.from(process.env.DOCUMENT_ENCRYPTION_KEY!, "hex");

export async function putChatMedia(data: Uint8Array): Promise<StoredMedia> {
  if (!storageConfigured()) return { data: Buffer.from(data), objectKey: null };
  const objectKey = `private/chat-media/${randomUUID()}`;
  await storage().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: objectKey,
      Body: encryptDocument(Buffer.from(data), key()),
      ContentType: "application/octet-stream",
      ServerSideEncryption: "AES256",
    }),
    { abortSignal: AbortSignal.timeout(15000) },
  );
  return { data: null, objectKey };
}

/** حذف ملف رُفع ثم فشل حفظ رسالته؛ تعذّر الحذف لا يغيّر النتيجة. */
export async function dropChatMedia(stored: StoredMedia) {
  if (!stored.objectKey) return;
  await storage()
    .send(
      new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: stored.objectKey,
      }),
    )
    .catch(() => {});
}

export async function readChatMedia(row: {
  data: Buffer | null;
  object_key: string | null;
}) {
  if (row.data) return row.data;
  if (!row.object_key) throw new HttpError(404, "الرسالة غير موجودة");
  const result = await storage().send(
    new GetObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: row.object_key,
    }),
    { abortSignal: AbortSignal.timeout(15000) },
  );
  if (!result.Body) throw new HttpError(404, "الرسالة غير موجودة");
  return decryptDocument(
    Buffer.from(await result.Body.transformToByteArray()),
    key(),
  );
}

/** نوع الصورة من بايتاتها الأولى: JPEG أو PNG أو WebP فقط. */
export function imageMime(data: Uint8Array): string | null {
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff)
    return "image/jpeg";
  if (
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47
  )
    return "image/png";
  if (
    String.fromCharCode(...data.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...data.subarray(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}
