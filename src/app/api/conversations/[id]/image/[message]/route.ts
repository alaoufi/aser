import { api } from "@/server/http";
import { requireUser } from "@/server/auth";
import { imageOf } from "@/server/chat";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; message: string }> };
/** صورة رسالة لطرفي المحادثة فقط. */
export const GET = api(async (request, context: Context) => {
  const user = await requireUser(request);
  const { id, message } = await context.params;
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(await imageOf(user, id, message)), {
    headers: {
      "Content-Type": "image/webp",
      ...(download && {
        "Content-Disposition": 'attachment; filename="jdatna-image.webp"',
      }),
      "Cache-Control": "private, max-age=86400",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
