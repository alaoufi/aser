import { api, json, jsonBody } from "@/server/http";
import { requireUser, rateLimit } from "@/server/auth";
import { categoryProducts, moveCategoryProducts } from "@/server/admin";
/** منتجات القسم لنقلها (طلب المالك 2026-12-20). */
export const GET = api(async (request) => {
  const user = await requireUser(request);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return json({ products: await categoryProducts(user, id) });
});
/** نقل كل منتجات القسم أو المختارة منها إلى قسم آخر. */
export const POST = api(async (request) => {
  const user = await requireUser(request);
  await rateLimit("admin-write:" + user.id, 120, 3600);
  return json(await moveCategoryProducts(user, await jsonBody(request)));
}, true);
