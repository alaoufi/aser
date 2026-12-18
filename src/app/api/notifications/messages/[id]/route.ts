import { api, json } from "@/server/http";
import { requireUser } from "@/server/auth";
import { readAdminMessage } from "@/server/admin-messages";
/** رسالة الإدارة لمستلمها (تُعلَّم مقروءة). */
export const GET = api(async (request, context) => {
  const { id } = await context.params;
  return json(await readAdminMessage(await requireUser(request), id));
});
