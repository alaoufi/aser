import { api } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminMessageImage } from "@/server/admin-messages";
export const runtime = "nodejs";
/** صورة رسالة الإدارة: لمستلمها ومن له صلاحية المراسلة فقط. */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  const data = await adminMessageImage(await requireUser(request), id);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
});
