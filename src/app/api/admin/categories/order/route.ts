import { api, json, jsonBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { moveCategoryOrder } from "@/server/admin";
/** ترتيب الأقسام بالأسهم (طلب المالك 2026-12-21). */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await moveCategoryOrder(user, await jsonBody(request)));
}, true);
