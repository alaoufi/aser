import { HttpError } from "./security";
import { imageMime } from "./chat-media";

/**
 * السند في المحادثة (طلب المالك 2026-12-12): سند تحويل أو إيصال يرفعه أي الطرفين، صورة أو PDF،
 * «بدقة جيدة ويكون بالامكان تحميله». الصورة تبقى بأبعادها الأصلية وتُحذف بياناتها المخفية (موقع التصوير
 * ونوع الجهاز) بإعادة حفظها بجودة عالية، وملف PDF يُحفظ كما هو بعد التحقق من أنه PDF.
 */
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

export type PreparedReceipt = {
  mime: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  fileName: string;
  data: Buffer;
  width: number | null;
  height: number | null;
};

const isPdf = (data: Uint8Array) =>
  String.fromCharCode(...data.subarray(0, 5)) === "%PDF-";

/** اسم ملف آمن للتحميل: بلا مسارات ولا رموز تحكم، وبامتداد يطابق النوع. */
export function receiptFileName(raw: string, mime: PreparedReceipt["mime"]) {
  const ext =
    mime === "application/pdf"
      ? "pdf"
      : mime === "image/png"
        ? "png"
        : mime === "image/webp"
          ? "webp"
          : "jpg";
  const base = (raw.split(/[\\/]/).pop() ?? "")
    .replace(/\.[^.]*$/, "")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: حذف رموز التحكم من اسم الملف
    .replace(/[\u0000-\u001f\u007f"<>:|?*]/g, "")
    .trim()
    .slice(0, 100);
  return `${base || "سند"}.${ext}`;
}

export async function prepareReceipt(
  data: Uint8Array,
  name: string,
): Promise<PreparedReceipt> {
  if (data.byteLength < 100)
    throw new HttpError(400, "الملف فارغ", { textKey: "chat.receipt.empty" });
  if (data.byteLength > RECEIPT_MAX_BYTES)
    throw new HttpError(413, "السند أكبر من 10 ميجابايت", {
      textKey: "chat.receipt.tooBig",
    });
  if (isPdf(data))
    return {
      mime: "application/pdf",
      fileName: receiptFileName(name, "application/pdf"),
      data: Buffer.from(data),
      width: null,
      height: null,
    };
  const mime = imageMime(data) as PreparedReceipt["mime"] | null;
  if (!mime)
    throw new HttpError(400, "أرسل السند صورة أو ملف PDF", {
      textKey: "chat.receipt.type",
    });
  const { default: sharp } = await import("sharp");
  try {
    const img = sharp(data, {
      limitInputPixels: 60_000_000,
      failOn: "error",
      animated: false,
    }).rotate();
    // الدقة كما هي؛ إعادة الحفظ تحذف البيانات المخفية.
    const encoded =
      mime === "image/png"
        ? img.png({ compressionLevel: 9 })
        : mime === "image/webp"
          ? img.webp({ quality: 95 })
          : img.jpeg({ quality: 95, mozjpeg: true });
    const { data: out, info } = await encoded.toBuffer({
      resolveWithObject: true,
    });
    if (out.byteLength > RECEIPT_MAX_BYTES)
      throw new HttpError(413, "السند أكبر من 10 ميجابايت", {
        textKey: "chat.receipt.tooBig",
      });
    return {
      mime,
      fileName: receiptFileName(name, mime),
      data: out,
      width: info.width,
      height: info.height,
    };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "تعذّر قراءة الصورة", {
      textKey: "chat.receipt.unreadable",
    });
  }
}

/**
 * رد ملف السند: الصورة تُعرض في الصفحة وتُحمَّل عند الطلب، وPDF يُحمَّل دائمًا (لا يُعرض داخل الموقع).
 * اسم الملف بترميز RFC 5987 ليبقى عربيًا. خاص بالطرفين أو الإدارة، فلا يُخزَّن في وسطاء.
 */
export function receiptResponse(
  file: { mime: string; name: string; data: Buffer },
  download: boolean,
  cache: "private, max-age=86400" | "private, no-store",
) {
  const attachment = download || file.mime === "application/pdf";
  const ascii = file.name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.data.byteLength),
      "Content-Disposition": `${attachment ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": cache,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
