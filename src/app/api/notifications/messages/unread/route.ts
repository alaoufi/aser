import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { unreadAdminMessage } from "@/server/admin-messages";
/** أحدث رسالة إدارة غير مقروءة للعضو، لنافذة الموقع. */
export const GET = api(async (request) =>
  json(await unreadAdminMessage(await requireUser(request))),
);
