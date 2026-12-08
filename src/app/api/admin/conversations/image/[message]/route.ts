import { api } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminImage } from "@/server/chat";
export const runtime = "nodejs";
type Context = { params: Promise<{ message: string }> };
/** صورة رسالة في محادثة محذوفة، للإدارة فقط. */
export const GET = api(async (request, context: Context) => {
  const data = await adminImage(
    await requireUser(request),
    (await context.params).message,
  );
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
