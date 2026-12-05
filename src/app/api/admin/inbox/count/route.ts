import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { inboxCount } from "@/server/admin-inbox";
/** عدد غير المعالَج في «صندوق الإشعارات» (لشارة القائمة). */
export const GET = api(async (request) =>
  json(await inboxCount(await requireUser(request))),
);
