import { api } from "@/server/http";
import { requireUser } from "@/server/auth";
import { receiptOf } from "@/server/chat";
import { receiptResponse } from "@/server/chat-receipt";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string; message: string }> };
/** السند لطرفي المحادثة: عرض الصورة، أو تحميله بـ ?download=1 (PDF يُحمَّل دائمًا). */
export const GET = api(async (request, context: Context) => {
  const user = await requireUser(request);
  const { id, message } = await context.params;
  return receiptResponse(
    await receiptOf(user, id, message),
    new URL(request.url).searchParams.get("download") === "1",
    "private, max-age=86400",
  );
});
