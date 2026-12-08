import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminChatTranscript } from "@/server/chat-monitor";
type Context = { params: Promise<{ id: string }> };
/** رسائل محادثة كاملة للإدارة؛ يُسجَّل الاطلاع في «سجل النشاطات». */
export const GET = api(async (request, context: Context) =>
  json({
    messages: await adminChatTranscript(
      await requireUser(request),
      (await context.params).id,
    ),
  }),
);
