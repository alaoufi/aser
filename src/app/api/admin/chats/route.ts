import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { adminChats } from "@/server/chat-monitor";
/** الإدارة ← «كل المحادثات»: القائمة، والبحث باسم أحد الطرفين (?q=). */
export const GET = api(async (request) =>
  json({
    chats: await adminChats(
      await requireUser(request),
      new URL(request.url).searchParams.get("q") ?? "",
    ),
  }),
);
