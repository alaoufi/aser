import { z } from "zod";
import { api } from "@/server/http";
import { HttpError } from "@/server/security";
import { sessionUser } from "@/server/auth";
import { productImage, thumbnail, THUMB_WIDTHS } from "@/server/media";
export const runtime = "nodejs";
/**
 * صورة منتج. العامة (منتج ظاهر من أسرة معتمدة) تُرد بلا قراءة الجلسة وبتخزين مؤقت أسبوعًا،
 * ومعرّفها يتغير مع كل رفع فلا تبقى نسخة قديمة. `?w=240|480|960` يرد مصغّرًا.
 * غير العامة (لصاحبها والإدارة) تبقى `no-store` وبحجمها الأصلي.
 */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  const uuid = z.uuid().parse(id);
  // العامة بلا قراءة الجلسة؛ غير الموجودة للعامة تُجرَّب لصاحبها والإدارة.
  const image = await productImage(uuid, null).catch(async (e) => {
    if (!(e instanceof HttpError) || e.status !== 404) throw e;
    return productImage(uuid, await sessionUser(request));
  });
  const width = Number(new URL(request.url).searchParams.get("w"));
  const sized =
    image.shared && (THUMB_WIDTHS as readonly number[]).includes(width);
  const data = sized
    ? await thumbnail(uuid, width, image.original, image.objectKey)
    : await image.original();
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": sized ? "image/webp" : image.mime,
      "Cache-Control": image.shared
        ? "public, max-age=604800, immutable"
        : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
