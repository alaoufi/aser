import { api, json, jsonBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { categoryFamilies, moveCategoryFamilies } from "@/server/admin";
/** الأسر التي اختارت القسم (طلب المالك 2026-12-21). */
export const GET = api(async (request) => {
  const user = await requireUser(request);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return json({ families: await categoryFamilies(user, id) });
});
/** نقل كل الأسر أو المختارة منها إلى قسم آخر، مع منتجاتها فيه. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await moveCategoryFamilies(user, await jsonBody(request)));
}, true);
